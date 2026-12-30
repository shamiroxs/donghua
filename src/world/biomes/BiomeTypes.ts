/** Built-in initial biome identifiers. */
export type BuiltinBiomeId =
  | 'grassland'
  | 'forest'
  | 'dense_forest'
  | 'desert'
  | 'snow'
  | 'rocky_mountains'
  | 'swamp'
  | 'alpine';

/**
 * Extensible biome identifier supporting future custom fantasy biomes
 * (e.g., `'spiritual_forest'`, `'celestial_peaks'`, `'corrupted_wastes'`).
 */
export type BiomeId = BuiltinBiomeId | (string & {});

/** Normalized environmental inputs evaluated at a world XZ coordinate. */
export interface ClimateSample {
  /** Elevation in world meters. */
  readonly elevation: number;
  /** Elevation relative to global sea level (meters). */
  readonly relativeElevation: number;
  /** Normalized temperature in [0, 1] (0 = freezing, 1 = scorching). */
  readonly temperature: number;
  /** Normalized moisture in [0, 1] (0 = arid, 1 = drenched). */
  readonly moisture: number;
  /** Normalized slope factor in [0, 1] (0 = flat, 1 = vertical cliff). */
  readonly slopeFactor: number;
}

/** RGB color triplet in [0, 1]. */
export interface BiomeColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/** Vegetation and prop density targets per chunk for a biome. */
export interface BiomeFoliageProfile {
  readonly treeDensity: number;
  readonly bushDensity: number;
  readonly grassDensity: number;
  readonly rockDensity: number;
  readonly canopyTint: number;
  readonly trunkTint: number;
  readonly grassTint: number;
}

/** Complete reusable definition of a single biome. */
export interface BiomeDefinition {
  readonly id: BiomeId;
  readonly label: string;
  /** Ideal normalized environmental range. */
  readonly minElevation: number;
  readonly maxElevation: number;
  readonly idealTemperature: number;
  readonly idealMoisture: number;
  readonly maxSlope: number;
  /** Selection priority bonus for specialized or fantasy biomes. */
  readonly priority: number;
  /** Primary surface albedo (flat ground). */
  readonly baseColor: BiomeColor;
  /** Secondary slope/cliff albedo blended on steeper angles. */
  readonly slopeColor: BiomeColor;
  /** Foliage & prop spawn profile. */
  readonly foliage: BiomeFoliageProfile;
  /** Optional fantasy tag metadata for future shaders, weather, or audio. */
  readonly tags?: readonly string[];
}
