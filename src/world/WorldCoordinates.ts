import type {
  ChunkCoord,
  ChunkId,
  WorldBounds2,
  WorldVec2,
  WorldVec3
} from './WorldTypes';

/**
 * Coordinate conversion utilities following Engine Core v1 conventions:
 * - Right-handed, Y-up (+X right, +Y up, -Z forward)
 * - World coordinates in meters
 * - Chunk (cx, cz) spans:
 *     x in [cx * chunkSize, (cx + 1) * chunkSize)
 *     z in [cz * chunkSize, (cz + 1) * chunkSize)
 */

/** Creates a stable string ID for a chunk coordinate. */
export function chunkId(cx: number, cz: number): ChunkId {
  return `${Math.trunc(cx)}:${Math.trunc(cz)}`;
}

/** Parses a chunk ID produced by `chunkId` back into integer coordinates. */
export function parseChunkId(id: ChunkId): ChunkCoord {
  const parts = id.split(':');
  if (parts.length !== 2) {
    throw new Error(`Invalid chunk ID: "${id}"`);
  }
  const cx = Number(parts[0]);
  const cz = Number(parts[1]);
  if (!Number.isInteger(cx) || !Number.isInteger(cz)) {
    throw new Error(`Invalid chunk coordinates in ID: "${id}"`);
  }
  return { cx, cz };
}

/** Converts world XZ coordinates (meters) to containing integer chunk coordinate. */
export function worldToChunk(
  worldX: number,
  worldZ: number,
  chunkSize: number
): ChunkCoord {
  return {
    cx: Math.floor(worldX / chunkSize),
    cz: Math.floor(worldZ / chunkSize)
  };
}

/** Returns the minimum-corner (origin) world XZ position of a chunk. */
export function chunkToWorldOrigin(
  cx: number,
  cz: number,
  chunkSize: number
): WorldVec2 {
  return {
    x: cx * chunkSize,
    z: cz * chunkSize
  };
}

/** Returns the horizontal center world XZ position of a chunk. */
export function chunkToWorldCenter(
  cx: number,
  cz: number,
  chunkSize: number
): WorldVec2 {
  return {
    x: (cx + 0.5) * chunkSize,
    z: (cz + 0.5) * chunkSize
  };
}

/** Returns the world-space XZ bounding rectangle of a chunk. */
export function getChunkBounds(
  cx: number,
  cz: number,
  chunkSize: number
): WorldBounds2 {
  const minX = cx * chunkSize;
  const minZ = cz * chunkSize;
  return {
    minX,
    maxX: minX + chunkSize,
    minZ,
    maxZ: minZ + chunkSize
  };
}

/** Converts a world XZ position into local [0, chunkSize) coordinates inside its chunk. */
export function worldToChunkLocal(
  worldX: number,
  worldZ: number,
  chunkSize: number
): { coord: ChunkCoord; localX: number; localZ: number } {
  const coord = worldToChunk(worldX, worldZ, chunkSize);
  return {
    coord,
    localX: worldX - coord.cx * chunkSize,
    localZ: worldZ - coord.cz * chunkSize
  };
}

/** Converts local coordinates within a chunk back to world XZ coordinates. */
export function chunkLocalToWorld(
  cx: number,
  cz: number,
  localX: number,
  localZ: number,
  chunkSize: number
): WorldVec2 {
  return {
    x: cx * chunkSize + localX,
    z: cz * chunkSize + localZ
  };
}

/** Returns horizontal Euclidean distance from a world XZ point to a chunk's center. */
export function distanceToChunkXZ(
  worldX: number,
  worldZ: number,
  cx: number,
  cz: number,
  chunkSize: number
): number {
  const centerX = (cx + 0.5) * chunkSize;
  const centerZ = (cz + 0.5) * chunkSize;
  const dx = worldX - centerX;
  const dz = worldZ - centerZ;
  return Math.hypot(dx, dz);
}

/** Returns Chebyshev grid distance (max(|dx|, |dz|)) between two chunk coordinates. */
export function chebyshevChunkDistance(a: ChunkCoord, b: ChunkCoord): number {
  return Math.max(Math.abs(a.cx - b.cx), Math.abs(a.cz - b.cz));
}

/** Returns true if a world XZ coordinate lies inside the given 2D bounds. */
export function isInsideBounds2(
  worldX: number,
  worldZ: number,
  bounds: WorldBounds2
): boolean {
  return (
    worldX >= bounds.minX &&
    worldX < bounds.maxX &&
    worldZ >= bounds.minZ &&
    worldZ < bounds.maxZ
  );
}

/** Clamps a number to [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Computes a smooth Hermite interpolation factor in [0, 1]. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Linearly interpolates between a and b by t. */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Helper constructing a `WorldVec3`. */
export function vec3(x: number, y: number, z: number): WorldVec3 {
  return { x, y, z };
}
