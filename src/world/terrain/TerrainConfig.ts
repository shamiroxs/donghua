import type { WorldConfig, WorldTerrainSettings } from '../WorldConfig';

/**
 * Pure terrain-generation configuration derived from `WorldConfig`.
 * Keeps `src/world/terrain/` usable standalone in headless workers or tests.
 */
export interface TerrainConfig extends WorldTerrainSettings {
  chunkSize: number;
  seaLevel: number;
  wireframe: boolean;
}

/** Optional deterministic height adjustment hook (used by water carving, settlements, craters). */
export type HeightModifier = (
  worldX: number,
  worldZ: number,
  baseHeight: number
) => number;

/** Extracts a standalone `TerrainConfig` from a `WorldConfig`. */
export function createTerrainConfig(world: WorldConfig): TerrainConfig {
  return {
    ...world.terrain,
    chunkSize: world.chunkSize,
    seaLevel: world.seaLevel,
    wireframe: world.wireframe
  };
}
