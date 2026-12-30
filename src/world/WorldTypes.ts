/**
 * Shared world-system data types.
 *
 * Coordinate convention (matches Engine Core v1):
 * - Right-handed Cartesian space
 * - Y-up (+X right, +Y up, -Z forward)
 * - World units: meters
 * - Angles: radians
 * - Time: seconds
 *
 * This module intentionally has zero Three.js or Physics worker dependencies
 * so generation logic remains decoupled from rendering and physics backends.
 */

/** 3D position or direction vector in world meters. */
export interface WorldVec3 {
  x: number;
  y: number;
  z: number;
}

/** 2D horizontal vector on the XZ world plane (meters). */
export interface WorldVec2 {
  x: number;
  z: number;
}

/** Axis-aligned 3D bounding box in world meters. */
export interface WorldBounds3 {
  min: WorldVec3;
  max: WorldVec3;
}

/** Axis-aligned 2D bounding box on the XZ plane (meters). */
export interface WorldBounds2 {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Integer chunk grid coordinates on the XZ plane. */
export interface ChunkCoord {
  readonly cx: number;
  readonly cz: number;
}

/** Stable string identifier for a chunk coordinate, formatted as "cx:cz". */
export type ChunkId = string;

/** Lifecycle state of a single world chunk. */
export type ChunkState =
  | 'unloaded'
  | 'queued'
  | 'generating'
  | 'ready'
  | 'disposed';

/** Independent deterministic RNG stream domains. */
export type WorldRandomDomain =
  | 'terrain'
  | 'biomes'
  | 'vegetation'
  | 'props'
  | 'water'
  | 'settlements'
  | 'weather'
  | 'fx';

/**
 * Future-facing point-of-interest categories so later milestones
 * (settlements, cultivation sects, ruins, caves, dungeons) can reserve
 * coordinates and flatten terrain without rewriting core terrain code.
 */
export type WorldFeatureKind =
  | 'lake'
  | 'river'
  | 'settlement'
  | 'sect'
  | 'ruin'
  | 'shrine'
  | 'dungeon'
  | 'cave'
  | 'battlefield';

/** Reserved spatial footprint metadata for future world systems. */
export interface WorldFeatureReservation {
  readonly id: string;
  readonly kind: WorldFeatureKind;
  readonly center: WorldVec3;
  readonly radius: number;
  readonly seed: number;
}

/**
 * Physics terrain collision strategy.
 *
 * Physics Module v1 exposes only box, sphere, capsule, and cylinder shapes
 * (no heightfield, triangle mesh, convex hull, raycasts, or sensors).
 * - 'none': visual terrain only; physics handled externally by the scene.
 * - 'flat_ground_plane': single oversized static box at `groundPlaneY`.
 * - 'coarse_chunk_boxes': one static box per nearby chunk at its mean height
 *   (approximate only; documented limitation until Jolt heightfields exist).
 */
export type TerrainPhysicsMode =
  | 'none'
  | 'flat_ground_plane'
  | 'coarse_chunk_boxes';

/** Lightweight diagnostics snapshot emitted by WorldManager. */
export interface WorldDiagnostics {
  readonly seed: string;
  readonly numericSeed: number;
  readonly loadedChunks: number;
  readonly queuedChunks: number;
  readonly activeInstances: number;
  readonly waterFeatures: number;
  readonly physicsBodies: number;
  readonly physicsMode: TerrainPhysicsMode;
  readonly cameraChunk: ChunkCoord;
}
