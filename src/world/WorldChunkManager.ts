import * as THREE from 'three';
import type { PhysicsBodyId } from '../physics';
import type { WorldStreamingSettings } from './WorldConfig';
import {
  chebyshevChunkDistance,
  chunkId,
  distanceToChunkXZ,
  worldToChunk
} from './WorldCoordinates';
import type { WorldEventBus } from './WorldEvents';
import type { TerrainLOD } from './terrain/TerrainLOD';
import type { ChunkCoord, ChunkId } from './WorldTypes';
import { WorldChunk } from './WorldChunk';

/** Callbacks provided by `WorldManager` to populate/update chunk contents. */
export interface ChunkLifecycleDelegate {
  buildChunk(chunk: WorldChunk, lod: number): void;
  updateChunkLod(chunk: WorldChunk, nextLod: number): void;
  releasePhysicsBody?(id: PhysicsBodyId): void;
}

/**
 * Manages chunk creation, distance-sorted streaming queues, hysteresis unloading,
 * neighbor lookups, and LOD transitions.
 *
 * Compatible with future asynchronous worker-based chunk generation because
 * loading requests are queued and budgeted per tick rather than built synchronously
 * across the entire world.
 */
export class WorldChunkManager {
  readonly group = new THREE.Group();
  private readonly chunks = new Map<ChunkId, WorldChunk>();
  private readonly queue: ChunkCoord[] = [];
  private readonly queuedIds = new Set<ChunkId>();

  private lastFocusX = Infinity;
  private lastFocusZ = Infinity;
  private lastCenterChunk: ChunkCoord | null = null;

  constructor(
    private readonly chunkSize: number,
    private readonly streaming: WorldStreamingSettings,
    private readonly lod: TerrainLOD,
    private readonly events: WorldEventBus,
    private readonly delegate: ChunkLifecycleDelegate
  ) {
    this.group.name = 'world_chunks';
  }

  /** Number of currently loaded chunks. */
  get loadedCount(): number {
    return this.chunks.size;
  }

  /** Number of chunks waiting in the build queue. */
  get queuedCount(): number {
    return this.queue.length;
  }

  /** Current camera chunk coordinate (or origin if not yet updated). */
  get centerChunk(): ChunkCoord {
    return this.lastCenterChunk ?? { cx: 0, cz: 0 };
  }

  /** Total instanced items across all active chunks. */
  get totalInstances(): number {
    let total = 0;
    for (const chunk of this.chunks.values()) {
      total += chunk.instanceCount;
    }
    return total;
  }

  /** Total tracked physics proxy body IDs across active chunks. */
  get totalPhysicsBodies(): number {
    let total = 0;
    for (const chunk of this.chunks.values()) {
      total += chunk.physicsBodyIds.length;
    }
    return total;
  }

  /** Retrieves a loaded chunk by coordinate, or `undefined` if unloaded. */
  getChunk(coord: ChunkCoord): WorldChunk | undefined {
    return this.chunks.get(chunkId(coord.cx, coord.cz));
  }

  /** Neighbor-aware lookup relative to a chunk coordinate. */
  getNeighbor(coord: ChunkCoord, dx: number, dz: number): WorldChunk | undefined {
    return this.chunks.get(chunkId(coord.cx + dx, coord.cz + dz));
  }

  /** Returns an iterable snapshot of all loaded chunks. */
  getLoadedChunks(): WorldChunk[] {
    return Array.from(this.chunks.values());
  }

  /**
   * Forces immediate loading of all chunks inside `viewRadius` around `(focusX, focusZ)`.
   * Useful during initial scene startup so the user sees a complete landscape on frame 1.
   */
  preloadAround(focusX: number, focusZ: number): void {
    this.lastFocusX = Infinity;
    this.lastFocusZ = Infinity;
    this.updateQueue(focusX, focusZ);

    while (this.queue.length > 0) {
      this.processNextQueuedChunk(focusX, focusZ);
    }
  }

  /**
   * Advances chunk streaming and LOD updates for the current camera XZ position.
   * Safe to call once per frame or on a slower streaming interval.
   */
  update(focusX: number, focusZ: number): void {
    const moved = Math.hypot(focusX - this.lastFocusX, focusZ - this.lastFocusZ);
    if (moved >= this.streaming.updateDistanceThreshold) {
      this.updateQueue(focusX, focusZ);
      this.unloadFarChunks(worldToChunk(focusX, focusZ, this.chunkSize));
    }

    // Build up to budget per tick (closest chunks first)
    let built = 0;
    while (this.queue.length > 0 && built < this.streaming.maxChunksPerUpdate) {
      this.processNextQueuedChunk(focusX, focusZ);
      built++;
    }

    // Update LOD levels for already-loaded chunks
    for (const chunk of this.chunks.values()) {
      if (chunk.state !== 'ready' || !chunk.terrain) {
        continue;
      }
      const dist = distanceToChunkXZ(
        focusX,
        focusZ,
        chunk.coord.cx,
        chunk.coord.cz,
        this.chunkSize
      );
      const nextLod = this.lod.selectLod(dist, chunk.terrain.lod);
      if (nextLod !== chunk.terrain.lod) {
        const previousLod = chunk.terrain.lod;
        this.delegate.updateChunkLod(chunk, nextLod);
        this.events.emit('chunkLodChanged', {
          id: chunk.id,
          coord: chunk.coord,
          previousLod,
          nextLod
        });
      }
    }
  }

  /** Disposes and unloads every active chunk and clears pending queues. */
  clear(): void {
    this.queue.length = 0;
    this.queuedIds.clear();

    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.root);
      chunk.dispose(this.delegate.releasePhysicsBody);
      this.events.emit('chunkUnloaded', {
        id: chunk.id,
        coord: chunk.coord,
        lod: chunk.terrain?.lod ?? 0
      });
    }
    this.chunks.clear();
    this.lastFocusX = Infinity;
    this.lastFocusZ = Infinity;
    this.lastCenterChunk = null;
  }

  private updateQueue(focusX: number, focusZ: number): void {
    this.lastFocusX = focusX;
    this.lastFocusZ = focusZ;

    const center = worldToChunk(focusX, focusZ, this.chunkSize);
    if (
      !this.lastCenterChunk ||
      center.cx !== this.lastCenterChunk.cx ||
      center.cz !== this.lastCenterChunk.cz
    ) {
      const previous = this.lastCenterChunk;
      this.lastCenterChunk = center;
      this.events.emit('streamingCenterChanged', { previous, current: center });
    }

    const r = this.streaming.viewRadius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const coord: ChunkCoord = { cx: center.cx + dx, cz: center.cz + dz };
        const id = chunkId(coord.cx, coord.cz);
        if (this.chunks.has(id) || this.queuedIds.has(id)) {
          continue;
        }
        this.queuedIds.add(id);
        this.queue.push(coord);
        this.events.emit('chunkRequested', {
          id,
          coord,
          lod: this.lod.selectLod(
            distanceToChunkXZ(focusX, focusZ, coord.cx, coord.cz, this.chunkSize)
          )
        });
      }
    }

    // Drop stale queued entries that fell outside unloadRadius
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const c = this.queue[i];
      if (chebyshevChunkDistance(c, center) > this.streaming.unloadRadius) {
        this.queuedIds.delete(chunkId(c.cx, c.cz));
        this.queue.splice(i, 1);
      }
    }

    // Sort descending by distance so pop() yields the closest chunk in O(1)
    this.queue.sort((a, b) => {
      const da = distanceToChunkXZ(focusX, focusZ, a.cx, a.cz, this.chunkSize);
      const db = distanceToChunkXZ(focusX, focusZ, b.cx, b.cz, this.chunkSize);
      return db - da;
    });
  }

  private processNextQueuedChunk(focusX: number, focusZ: number): void {
    const coord = this.queue.pop();
    if (!coord) {
      return;
    }
    const id = chunkId(coord.cx, coord.cz);
    this.queuedIds.delete(id);

    if (this.chunks.has(id)) {
      return;
    }

    const dist = distanceToChunkXZ(focusX, focusZ, coord.cx, coord.cz, this.chunkSize);
    const initialLod = this.lod.selectLod(dist);

    const chunk = new WorldChunk(coord);
    chunk.state = 'generating';
    this.delegate.buildChunk(chunk, initialLod);
    chunk.state = 'ready';

    this.chunks.set(id, chunk);
    this.group.add(chunk.root);

    this.events.emit('chunkGenerated', { id, coord, lod: initialLod });
    this.events.emit('chunkLoaded', { id, coord, lod: initialLod });
  }

  private unloadFarChunks(center: ChunkCoord): void {
    const toUnload: WorldChunk[] = [];
    for (const chunk of this.chunks.values()) {
      if (chebyshevChunkDistance(chunk.coord, center) > this.streaming.unloadRadius) {
        toUnload.push(chunk);
      }
    }

    for (const chunk of toUnload) {
      this.chunks.delete(chunk.id);
      this.group.remove(chunk.root);
      const lastLod = chunk.terrain?.lod ?? 0;
      chunk.dispose(this.delegate.releasePhysicsBody);
      this.events.emit('chunkUnloaded', {
        id: chunk.id,
        coord: chunk.coord,
        lod: lastLod
      });
    }
  }
}
