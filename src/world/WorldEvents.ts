import { EventSystem } from '../core/EventSystem';
import type { ChunkCoord, ChunkId, WorldDiagnostics } from './WorldTypes';

/** Payload emitted when a chunk is loaded, generated, or unloaded. */
export interface WorldChunkEvent {
  readonly id: ChunkId;
  readonly coord: ChunkCoord;
  readonly lod: number;
}

/** Payload emitted when a chunk transitions between LOD levels. */
export interface WorldChunkLodEvent {
  readonly id: ChunkId;
  readonly coord: ChunkCoord;
  readonly previousLod: number;
  readonly nextLod: number;
}

/** Payload emitted when the streaming focus chunk changes. */
export interface WorldStreamingCenterEvent {
  readonly previous: ChunkCoord | null;
  readonly current: ChunkCoord;
}

/** Complete map of typed world-system events. */
export interface WorldEvents {
  worldInitialized: WorldDiagnostics;
  worldRegenerated: WorldDiagnostics;
  worldDisposed: void;
  chunkRequested: WorldChunkEvent;
  chunkGenerated: WorldChunkEvent;
  chunkLoaded: WorldChunkEvent;
  chunkUnloaded: WorldChunkEvent;
  chunkLodChanged: WorldChunkLodEvent;
  streamingCenterChanged: WorldStreamingCenterEvent;
  waterUpdated: { lakeCount: number; riverCount: number };
  error: Error;
}

/**
 * Typed event bus for the world system built directly on Engine Core v1's `EventSystem`.
 */
export class WorldEventBus extends EventSystem<WorldEvents> {}
