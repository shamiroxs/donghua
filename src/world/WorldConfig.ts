import type { TerrainPhysicsMode } from './WorldTypes';

/**
 * Configuration for terrain heightmap and fractal noise synthesis.
 */
export interface WorldTerrainSettings {
  /** Number of grid cells along each axis of a base heightmap (vertices = resolution + 1). */
  heightmapResolution: number;
  /** Maximum vertical displacement amplitude in meters. */
  amplitude: number;
  /** Base horizontal noise frequency in cycles per meter. */
  frequency: number;
  /** Number of fBm noise octaves (1..12). */
  octaves: number;
  /** Amplitude multiplier per octave (0..1). */
  persistence: number;
  /** Frequency multiplier per octave (> 1). */
  lacunarity: number;
  /** Blend factor for ridged mountain formations (0..1). */
  ridgeWeight: number;
  /** Frequency multiplier for ridged mountain noise. */
  ridgeFrequency: number;
  /** Minimum clamped world elevation in meters. */
  minElevation: number;
  /** Maximum clamped world elevation in meters. */
  maxElevation: number;
  /** Vertical skirt depth in meters added along chunk edges to prevent LOD cracks. */
  skirtDepth: number;
  /** Valley depression strength (0..1). */
  valleyStrength: number;
  /** Valley noise frequency in cycles per meter. */
  valleyFrequency: number;
  /** Optional base offset added to all elevations (meters). */
  baseElevation: number;
}

/**
 * Level-of-detail thresholds for terrain chunks.
 */
export interface WorldLodSettings {
  /** Segment counts per chunk edge ordered from highest detail (LOD 0) to lowest. */
  readonly resolutions: readonly number[];
  /** Maximum distance (meters from camera to chunk center) for each LOD level. */
  readonly distances: readonly number[];
}

/**
 * Chunk streaming and memory management settings.
 */
export interface WorldStreamingSettings {
  /** Active chunk radius in Chebyshev chunk units around camera. */
  viewRadius: number;
  /** Hysteresis radius at which chunks unload (must be >= viewRadius). */
  unloadRadius: number;
  /** Maximum number of chunks built per update tick to prevent frame spikes. */
  maxChunksPerUpdate: number;
  /** Minimum camera XZ travel (meters) before re-evaluating chunk queues. */
  updateDistanceThreshold: number;
}

/**
 * Water generation defaults.
 */
export interface WorldWaterSettings {
  /** Global water/sea plane elevation in meters. */
  seaLevel: number;
  /** Enable procedural basin lakes. */
  enableLakes: boolean;
  /** Enable procedural downhill river paths. */
  enableRivers: boolean;
  /** Maximum lake basins placed within the initial world region. */
  maxLakes: number;
  /** Maximum river paths traced within the initial world region. */
  maxRivers: number;
}

/**
 * Vegetation placement defaults (tuned for 720p / 30 FPS on integrated GPU).
 */
export interface WorldVegetationSettings {
  /** Enable instanced vegetation generation. */
  enabled: boolean;
  /** Global density multiplier applied on top of biome densities (0..2). */
  densityScale: number;
  /** Hard cap on tree instances per chunk. */
  maxTreesPerChunk: number;
  /** Hard cap on bush instances per chunk. */
  maxBushesPerChunk: number;
  /** Hard cap on grass tuft instances per chunk. */
  maxGrassPerChunk: number;
}

/**
 * Environmental prop placement defaults.
 */
export interface WorldPropSettings {
  /** Enable rocks, pillars, ruins, and shrines placement. */
  enabled: boolean;
  /** Hard cap on rocks per chunk. */
  maxRocksPerChunk: number;
  /** Probability per eligible chunk of spawning an ancient ruin/shrine landmark. */
  landmarkChance: number;
}

/**
 * Physics integration defaults respecting Physics Module v1 limits.
 */
export interface WorldPhysicsSettings {
  mode: TerrainPhysicsMode;
  /** Y elevation of the flat static ground plane when mode === 'flat_ground_plane'. */
  groundPlaneY: number;
  /** Half-width/half-depth of the flat static ground plane (meters). */
  groundPlaneHalfExtent: number;
  /** Radius in chunks around origin for coarse static box proxies. */
  coarseChunkRadius: number;
  /** Surface friction for static terrain proxies. */
  friction: number;
  /** Surface restitution for static terrain proxies. */
  restitution: number;
}

/**
 * Complete configuration object for the procedural world system.
 */
export interface WorldConfig {
  /** User-configurable deterministic seed string (any UTF-16 text). */
  seed: string;
  /** Horizontal chunk width and depth in meters. */
  chunkSize: number;
  /** Global sea/water level in meters (mirrors water.seaLevel convenience). */
  seaLevel: number;
  /** Enable wireframe overlay on terrain materials for debugging. */
  wireframe: boolean;
  terrain: WorldTerrainSettings;
  lod: WorldLodSettings;
  streaming: WorldStreamingSettings;
  water: WorldWaterSettings;
  vegetation: WorldVegetationSettings;
  props: WorldPropSettings;
  physics: WorldPhysicsSettings;
}

/** Partial deep-override input accepted by `createWorldConfig`. */
export interface WorldConfigOverrides {
  seed?: string;
  chunkSize?: number;
  seaLevel?: number;
  wireframe?: boolean;
  terrain?: Partial<WorldTerrainSettings>;
  lod?: Partial<WorldLodSettings>;
  streaming?: Partial<WorldStreamingSettings>;
  water?: Partial<WorldWaterSettings>;
  vegetation?: Partial<WorldVegetationSettings>;
  props?: Partial<WorldPropSettings>;
  physics?: Partial<WorldPhysicsSettings>;
}

/**
 * Default world configuration balanced for:
 * - Ryzen 5 5600U / integrated Radeon GPU / 8 GB RAM
 * - 1280x720 development viewport targeting ~30 FPS
 * - Rich visible fantasy landscape with hills, ridged peaks, valleys, biomes, and water
 */
export const DEFAULT_WORLD_CONFIG: Readonly<WorldConfig> = Object.freeze({
  seed: 'donghua-azure-peaks-001',
  chunkSize: 64,
  seaLevel: 1.5,
  wireframe: false,
  terrain: Object.freeze({
    heightmapResolution: 32,
    amplitude: 26,
    frequency: 0.0065,
    octaves: 5,
    persistence: 0.5,
    lacunarity: 2.05,
    ridgeWeight: 0.55,
    ridgeFrequency: 0.0042,
    minElevation: -10,
    maxElevation: 48,
    skirtDepth: 6,
    valleyStrength: 0.32,
    valleyFrequency: 0.0038,
    baseElevation: 2.0
  }),
  lod: Object.freeze({
    resolutions: Object.freeze([32, 16, 8]),
    distances: Object.freeze([96, 192, 360])
  }),
  streaming: Object.freeze({
    viewRadius: 3,
    unloadRadius: 4,
    maxChunksPerUpdate: 3,
    updateDistanceThreshold: 8
  }),
  water: Object.freeze({
    seaLevel: 1.5,
    enableLakes: true,
    enableRivers: true,
    maxLakes: 4,
    maxRivers: 3
  }),
  vegetation: Object.freeze({
    enabled: true,
    densityScale: 1.0,
    maxTreesPerChunk: 38,
    maxBushesPerChunk: 44,
    maxGrassPerChunk: 96
  }),
  props: Object.freeze({
    enabled: true,
    maxRocksPerChunk: 18,
    landmarkChance: 0.14
  }),
  physics: Object.freeze({
    mode: 'none',
    groundPlaneY: 0,
    groundPlaneHalfExtent: 128,
    coarseChunkRadius: 1,
    friction: 0.85,
    restitution: 0.08
  })
});

/**
 * Merges partial overrides into a validated `WorldConfig` clone.
 */
export function createWorldConfig(
  overrides: WorldConfigOverrides = {}
): WorldConfig {
  const seaLevel =
    overrides.seaLevel ??
    overrides.water?.seaLevel ??
    DEFAULT_WORLD_CONFIG.seaLevel;

  const config: WorldConfig = {
    seed: overrides.seed ?? DEFAULT_WORLD_CONFIG.seed,
    chunkSize: overrides.chunkSize ?? DEFAULT_WORLD_CONFIG.chunkSize,
    seaLevel,
    wireframe: overrides.wireframe ?? DEFAULT_WORLD_CONFIG.wireframe,
    terrain: {
      ...DEFAULT_WORLD_CONFIG.terrain,
      ...overrides.terrain
    },
    lod: {
      resolutions: [
        ...(overrides.lod?.resolutions ?? DEFAULT_WORLD_CONFIG.lod.resolutions)
      ],
      distances: [
        ...(overrides.lod?.distances ?? DEFAULT_WORLD_CONFIG.lod.distances)
      ]
    },
    streaming: {
      ...DEFAULT_WORLD_CONFIG.streaming,
      ...overrides.streaming
    },
    water: {
      ...DEFAULT_WORLD_CONFIG.water,
      ...overrides.water,
      seaLevel
    },
    vegetation: {
      ...DEFAULT_WORLD_CONFIG.vegetation,
      ...overrides.vegetation
    },
    props: {
      ...DEFAULT_WORLD_CONFIG.props,
      ...overrides.props
    },
    physics: {
      ...DEFAULT_WORLD_CONFIG.physics,
      ...overrides.physics
    }
  };

  validateWorldConfig(config);

  return config;
}

/**
 * Validates world configuration invariants and throws descriptive errors on invalid values.
 */
export function validateWorldConfig(config: WorldConfig): void {
  if (typeof config.seed !== 'string' || config.seed.length === 0) {
    throw new Error('WorldConfig.seed must be a non-empty string.');
  }

  if (!Number.isFinite(config.chunkSize) || config.chunkSize <= 0) {
    throw new Error('WorldConfig.chunkSize must be a positive finite number.');
  }

  if (!Number.isFinite(config.seaLevel)) {
    throw new Error('WorldConfig.seaLevel must be finite.');
  }

  const t = config.terrain;
  if (!Number.isInteger(t.heightmapResolution) || t.heightmapResolution < 2) {
    throw new Error('WorldConfig.terrain.heightmapResolution must be an integer >= 2.');
  }
  if (!Number.isFinite(t.amplitude) || t.amplitude < 0) {
    throw new Error('WorldConfig.terrain.amplitude must be >= 0.');
  }
  if (!Number.isFinite(t.frequency) || t.frequency <= 0) {
    throw new Error('WorldConfig.terrain.frequency must be > 0.');
  }
  if (!Number.isInteger(t.octaves) || t.octaves < 1 || t.octaves > 12) {
    throw new Error('WorldConfig.terrain.octaves must be an integer in [1, 12].');
  }
  if (!Number.isFinite(t.persistence) || t.persistence <= 0 || t.persistence >= 1) {
    throw new Error('WorldConfig.terrain.persistence must be in (0, 1).');
  }
  if (!Number.isFinite(t.lacunarity) || t.lacunarity <= 1) {
    throw new Error('WorldConfig.terrain.lacunarity must be > 1.');
  }
  if (t.minElevation >= t.maxElevation) {
    throw new Error('WorldConfig.terrain.minElevation must be less than maxElevation.');
  }
  if (!Number.isFinite(t.skirtDepth) || t.skirtDepth < 0) {
    throw new Error('WorldConfig.terrain.skirtDepth must be >= 0.');
  }

  const lod = config.lod;
  if (lod.resolutions.length === 0) {
    throw new Error('WorldConfig.lod.resolutions must contain at least one level.');
  }
  if (lod.resolutions.length !== lod.distances.length) {
    throw new Error('WorldConfig.lod.resolutions and distances must have equal length.');
  }
  for (let i = 0; i < lod.resolutions.length; i++) {
    const res = lod.resolutions[i];
    const dist = lod.distances[i];
    if (!Number.isInteger(res) || res < 2) {
      throw new Error(`Invalid LOD resolution at index ${i}: ${res}`);
    }
    if (!Number.isFinite(dist) || dist <= 0) {
      throw new Error(`Invalid LOD distance at index ${i}: ${dist}`);
    }
    if (i > 0 && dist <= lod.distances[i - 1]) {
      throw new Error('WorldConfig.lod.distances must be strictly increasing.');
    }
  }

  const s = config.streaming;
  if (!Number.isInteger(s.viewRadius) || s.viewRadius < 0) {
    throw new Error('WorldConfig.streaming.viewRadius must be an integer >= 0.');
  }
  if (!Number.isInteger(s.unloadRadius) || s.unloadRadius < s.viewRadius) {
    throw new Error('WorldConfig.streaming.unloadRadius must be >= viewRadius.');
  }
  if (!Number.isInteger(s.maxChunksPerUpdate) || s.maxChunksPerUpdate < 1) {
    throw new Error('WorldConfig.streaming.maxChunksPerUpdate must be an integer >= 1.');
  }
  if (!Number.isFinite(s.updateDistanceThreshold) || s.updateDistanceThreshold < 0) {
    throw new Error('WorldConfig.streaming.updateDistanceThreshold must be >= 0.');
  }

  if (config.vegetation.densityScale < 0) {
    throw new Error('WorldConfig.vegetation.densityScale must be >= 0.');
  }
}
