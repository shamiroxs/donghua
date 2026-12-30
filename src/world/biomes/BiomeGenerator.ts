import { clamp, lerp, smoothstep } from '../WorldCoordinates';
import { DEFAULT_BIOMES, hexToBiomeColor } from './BiomeConfig';
import { BiomeDistribution } from './BiomeDistribution';
import type {
  BiomeColor,
  BiomeDefinition,
  BiomeId,
  ClimateSample
} from './BiomeTypes';

const SHORE_SAND_COLOR = hexToBiomeColor(0xc2aa7a);
const RIVERBED_COLOR = hexToBiomeColor(0x4b5349);
const CLIFF_ROCK_COLOR = hexToBiomeColor(0x5b5d62);

/**
 * Evaluates and blends registered biomes from continuous environmental factors
 * (elevation, temperature, moisture, slope).
 *
 * New fantasy biomes (e.g. spiritual forests, corrupted lands, celestial peaks)
 * can be added via `registerBiome()` without modifying terrain generation code.
 */
export class BiomeGenerator {
  readonly distribution: BiomeDistribution;
  private readonly biomes = new Map<BiomeId, BiomeDefinition>();

  constructor(
    seed: number,
    initialBiomes: readonly BiomeDefinition[] = DEFAULT_BIOMES
  ) {
    this.distribution = new BiomeDistribution(seed);
    for (const def of initialBiomes) {
      this.biomes.set(def.id, def);
    }
  }

  /** Registers or overrides a biome definition. */
  registerBiome(definition: BiomeDefinition): void {
    this.biomes.set(definition.id, definition);
  }

  /** Retrieves a registered biome by ID. */
  getBiome(id: BiomeId): BiomeDefinition | undefined {
    return this.biomes.get(id);
  }

  /** Returns all registered biome definitions. */
  listBiomes(): BiomeDefinition[] {
    return Array.from(this.biomes.values());
  }

  /** Computes fitness score of a single biome for a given climate sample. */
  private scoreBiome(biome: BiomeDefinition, climate: ClimateSample): number {
    const tempDist = Math.abs(climate.temperature - biome.idealTemperature);
    const moistDist = Math.abs(climate.moisture - biome.idealMoisture);

    let elevPenalty = 0;
    if (climate.relativeElevation < biome.minElevation) {
      elevPenalty = (biome.minElevation - climate.relativeElevation) * 0.08;
    } else if (climate.relativeElevation > biome.maxElevation) {
      elevPenalty = (climate.relativeElevation - biome.maxElevation) * 0.08;
    }

    let slopePenalty = 0;
    if (climate.slopeFactor > biome.maxSlope) {
      slopePenalty = (climate.slopeFactor - biome.maxSlope) * 2.4;
    }

    const raw =
      biome.priority -
      tempDist * 1.35 -
      moistDist * 1.15 -
      elevPenalty -
      slopePenalty;

    return Math.max(0.001, raw);
  }

  /** Samples climate and returns the dominant biome at a world XZ coordinate. */
  classifyWorld(
    worldX: number,
    worldY: number,
    worldZ: number,
    slopeFactor: number,
    seaLevel: number
  ): { biome: BiomeDefinition; climate: ClimateSample } {
    const climate = this.distribution.sampleClimate(
      worldX,
      worldY,
      worldZ,
      slopeFactor,
      seaLevel
    );
    return {
      biome: this.classify(climate),
      climate
    };
  }

  /** Returns the highest-scoring biome for a precomputed climate sample. */
  classify(climate: ClimateSample): BiomeDefinition {
    let best: BiomeDefinition | undefined;
    let bestScore = -Infinity;

    for (const biome of this.biomes.values()) {
      const score = this.scoreBiome(biome, climate);
      if (score > bestScore) {
        bestScore = score;
        best = biome;
      }
    }

    if (!best) {
      throw new Error('BiomeGenerator has no registered biomes.');
    }
    return best;
  }

  /**
   * Computes a smoothly blended vertex color incorporating biome weights,
   * shoreline sand transitions, submerged riverbed tinting, and steep rock cliffs.
   */
  sampleBlendedColor(
    worldX: number,
    worldY: number,
    worldZ: number,
    slopeFactor: number,
    seaLevel: number
  ): BiomeColor {
    const climate = this.distribution.sampleClimate(
      worldX,
      worldY,
      worldZ,
      slopeFactor,
      seaLevel
    );

    // Weighted soft-max blend across all biomes for smooth visual transitions
    let r = 0;
    let g = 0;
    let b = 0;
    let totalWeight = 0;

    for (const biome of this.biomes.values()) {
      const score = this.scoreBiome(biome, climate);
      const w = Math.pow(score, 8);
      if (w < 1e-4) continue;

      const slopeMix = smoothstep(0.08, biome.maxSlope + 0.14, climate.slopeFactor);
      const br = lerp(biome.baseColor.r, biome.slopeColor.r, slopeMix);
      const bg = lerp(biome.baseColor.g, biome.slopeColor.g, slopeMix);
      const bb = lerp(biome.baseColor.b, biome.slopeColor.b, slopeMix);

      r += br * w;
      g += bg * w;
      b += bb * w;
      totalWeight += w;
    }

    if (totalWeight > 0) {
      r /= totalWeight;
      g /= totalWeight;
      b /= totalWeight;
    }

    // Steep rock cliff override regardless of biome
    const cliffBlend = smoothstep(0.24, 0.52, climate.slopeFactor);
    r = lerp(r, CLIFF_ROCK_COLOR.r, cliffBlend * 0.78);
    g = lerp(g, CLIFF_ROCK_COLOR.g, cliffBlend * 0.78);
    b = lerp(b, CLIFF_ROCK_COLOR.b, cliffBlend * 0.78);

    // Shoreline sand band around sea level
    const rel = climate.relativeElevation;
    if (rel < 1.6) {
      const sandMask = 1 - smoothstep(-0.3, 1.6, rel);
      r = lerp(r, SHORE_SAND_COLOR.r, sandMask * 0.65);
      g = lerp(g, SHORE_SAND_COLOR.g, sandMask * 0.65);
      b = lerp(b, SHORE_SAND_COLOR.b, sandMask * 0.65);
    }

    // Deep submerged riverbed darkening
    if (rel < -0.2) {
      const depthMask = clamp(smoothstep(-0.2, -3.5, rel), 0, 1);
      r = lerp(r, RIVERBED_COLOR.r, depthMask * 0.75);
      g = lerp(g, RIVERBED_COLOR.g, depthMask * 0.75);
      b = lerp(b, RIVERBED_COLOR.b, depthMask * 0.75);
    }

    return {
      r: clamp(r, 0, 1),
      g: clamp(g, 0, 1),
      b: clamp(b, 0, 1)
    };
  }
}
