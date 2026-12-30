import type { Heightmap } from './Heightmap';
import { HeightmapGenerator } from './HeightmapGenerator';
import type { HeightModifier, TerrainConfig } from './TerrainConfig';
import { TerrainSampling, type TerrainSample } from './TerrainSampling';

/**
 * High-level pure terrain data facade combining heightmap synthesis and sampling.
 * Completely independent of Three.js and Physics worker APIs.
 */
export class TerrainGenerator {
  readonly config: TerrainConfig;
  readonly heightmaps: HeightmapGenerator;
  readonly sampling: TerrainSampling;

  constructor(seed: number, config: TerrainConfig) {
    this.config = config;
    this.heightmaps = new HeightmapGenerator(seed, config);
    this.sampling = new TerrainSampling(this.heightmaps, 1.0);
  }

  /** Registers an elevation modifier (lakes, rivers, future settlements/craters). */
  addHeightModifier(modifier: HeightModifier): () => void {
    return this.heightmaps.addModifier(modifier);
  }

  /** Generates a chunk heightmap at the requested grid resolution. */
  generateHeightmap(cx: number, cz: number, resolution?: number): Heightmap {
    return this.heightmaps.generateChunkHeightmap(cx, cz, resolution);
  }

  /** Samples final terrain height (meters) at world XZ. */
  sampleHeight(worldX: number, worldZ: number): number {
    return this.sampling.getHeight(worldX, worldZ);
  }

  /** Samples full surface info (height, normal, slope) at world XZ. */
  sampleSurface(worldX: number, worldZ: number): TerrainSample {
    return this.sampling.sample(worldX, worldZ);
  }
}
