import * as THREE from 'three';
import type { PhysicsBodyId } from '../physics';
import type { BiomeId } from './biomes/BiomeTypes';
import type { TerrainChunk } from './terrain/TerrainChunk';
import { chunkId } from './WorldCoordinates';
import type { ChunkCoord, ChunkId, ChunkState } from './WorldTypes';

/**
 * Container owning all visual and metadata artifacts belonging to one world chunk.
 * Keeps terrain geometry, vegetation instances, props, and physics proxy IDs
 * grouped so chunk unloading releases memory deterministically.
 */
export class WorldChunk {
  readonly coord: ChunkCoord;
  readonly id: ChunkId;
  readonly root: THREE.Group;
  state: ChunkState = 'unloaded';
  dominantBiome: BiomeId = 'grassland';
  terrain?: TerrainChunk;
  readonly physicsBodyIds: PhysicsBodyId[] = [];
  private readonly disposers: Array<() => void> = [];
  instanceCount = 0;

  constructor(coord: ChunkCoord) {
    this.coord = { cx: coord.cx, cz: coord.cz };
    this.id = chunkId(coord.cx, coord.cz);
    this.root = new THREE.Group();
    this.root.name = `world_chunk_${this.id}`;
  }

  /** Attaches the chunk's terrain slice into the chunk root group. */
  setTerrain(terrain: TerrainChunk): void {
    if (this.terrain) {
      this.root.remove(this.terrain.mesh);
      this.terrain.dispose();
    }
    this.terrain = terrain;
    this.root.add(terrain.mesh);
  }

  /** Registers an arbitrary cleanup hook invoked when this chunk unloads. */
  onDispose(cleanup: () => void): void {
    this.disposers.push(cleanup);
  }

  /** Attaches an owned object (e.g., instanced mesh or landmark group) to this chunk. */
  addObject(object: THREE.Object3D, cleanup?: () => void): void {
    this.root.add(object);
    if (cleanup) {
      this.disposers.push(cleanup);
    }
  }

  /** Releases all chunk-owned resources and transitions state to `'disposed'`. */
  dispose(onReleasePhysicsBody?: (id: PhysicsBodyId) => void): void {
    if (this.state === 'disposed') {
      return;
    }
    this.state = 'disposed';

    for (let i = this.disposers.length - 1; i >= 0; i--) {
      this.disposers[i]();
    }
    this.disposers.length = 0;

    if (onReleasePhysicsBody) {
      for (const bodyId of this.physicsBodyIds) {
        onReleasePhysicsBody(bodyId);
      }
    }
    this.physicsBodyIds.length = 0;

    if (this.terrain) {
      this.root.remove(this.terrain.mesh);
      this.terrain.dispose();
      this.terrain = undefined;
    }

    this.root.clear();
    this.instanceCount = 0;
  }
}
