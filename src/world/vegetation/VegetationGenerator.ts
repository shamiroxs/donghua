import type { BiomeGenerator } from '../biomes/BiomeGenerator';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import type { WorldVegetationSettings } from '../WorldConfig';
import type { WorldSeedStreams } from '../WorldSeed';
import { generateCategoryPlacements } from './VegetationPlacement';
import type { ChunkVegetationData, VegetationRule } from './VegetationTypes';

const TREE_RULE: VegetationRule = {
  kind: 'tree',
  minSpacing: 5.5,
  maxSlopeRadians: 0.44,
  minHeightAboveWater: 0.85,
  maxHeightAboveWater: 28,
  minScale: 0.78,
  maxScale: 1.55,
  sinkDepth: 0.2
};

const BUSH_RULE: VegetationRule = {
  kind: 'bush',
  minSpacing: 2.6,
  maxSlopeRadians: 0.52,
  minHeightAboveWater: 0.45,
  maxHeightAboveWater: 25,
  minScale: 0.65,
  maxScale: 1.4,
  sinkDepth: 0.12
};

const GRASS_RULE: VegetationRule = {
  kind: 'grass',
  minSpacing: 1.4,
  maxSlopeRadians: 0.48,
  minHeightAboveWater: 0.3,
  maxHeightAboveWater: 20,
  minScale: 0.7,
  maxScale: 1.45,
  sinkDepth: 0.05
};

/**
 * Pure deterministic generator producing per-chunk vegetation instance lists.
 * Independent of Three.js so it can move into a Web Worker later without changes.
 */
export class VegetationGenerator {
  constructor(
    private readonly seeds: WorldSeedStreams,
    private readonly settings: WorldVegetationSettings,
    private readonly chunkSize: number,
    private readonly seaLevel: number
  ) {}

  generateChunk(
    cx: number,
    cz: number,
    terrain: TerrainGenerator,
    biomes: BiomeGenerator,
    isWaterAt?: (worldX: number, worldZ: number) => boolean
  ): ChunkVegetationData {
    if (!this.settings.enabled || this.settings.densityScale <= 0) {
      return { trees: [], bushes: [], grass: [], totalCount: 0 };
    }

    const treeRng = this.seeds.getChunkStream('vegetation', cx, cz, 101);
    const bushRng = this.seeds.getChunkStream('vegetation', cx, cz, 202);
    const grassRng = this.seeds.getChunkStream('vegetation', cx, cz, 303);

    const trees = generateCategoryPlacements(
      TREE_RULE,
      cx,
      cz,
      this.chunkSize,
      this.seaLevel,
      this.settings.maxTreesPerChunk,
      this.settings.densityScale,
      terrain,
      biomes,
      treeRng,
      undefined,
      isWaterAt
    );

    const bushes = generateCategoryPlacements(
      BUSH_RULE,
      cx,
      cz,
      this.chunkSize,
      this.seaLevel,
      this.settings.maxBushesPerChunk,
      this.settings.densityScale,
      terrain,
      biomes,
      bushRng,
      trees,
      isWaterAt
    );

    const grass = generateCategoryPlacements(
      GRASS_RULE,
      cx,
      cz,
      this.chunkSize,
      this.seaLevel,
      this.settings.maxGrassPerChunk,
      this.settings.densityScale,
      terrain,
      biomes,
      grassRng,
      undefined,
      isWaterAt
    );

    return {
      trees,
      bushes,
      grass,
      totalCount: trees.length + bushes.length + grass.length
    };
  }
}
