import { BiomeGenerator } from './biomes/BiomeGenerator';
import { PropPlacementGenerator } from './props/PropPlacement';
import { createTerrainConfig } from './terrain/TerrainConfig';
import { TerrainGenerator } from './terrain/TerrainGenerator';
import { VegetationGenerator } from './vegetation/VegetationGenerator';
import type { WorldConfig } from './WorldConfig';
import { WorldSeedStreams } from './WorldSeed';
import type { WorldFeatureReservation } from './WorldTypes';

/**
 * Pure deterministic world-data orchestrator uniting seed streams, terrain,
 * biomes, vegetation placement, and prop placement.
 *
 * Keeps generation independent of Three.js and Physics worker APIs so it can
 * execute identically in Node unit tests or future background Web Workers.
 */
export class WorldGenerator {
  readonly config: WorldConfig;
  readonly seeds: WorldSeedStreams;
  readonly terrain: TerrainGenerator;
  readonly biomes: BiomeGenerator;
  readonly vegetation: VegetationGenerator;
  readonly props: PropPlacementGenerator;

  /** Reserved POIs for future settlements, sects, ruins, caves, and dungeons. */
  private readonly reservations: WorldFeatureReservation[] = [];

  constructor(config: WorldConfig) {
    this.config = config;
    this.seeds = new WorldSeedStreams(config.seed);
    this.terrain = new TerrainGenerator(
      this.seeds.getDomainSeed('terrain'),
      createTerrainConfig(config)
    );
    this.biomes = new BiomeGenerator(this.seeds.getDomainSeed('biomes'));
    this.vegetation = new VegetationGenerator(
      this.seeds,
      config.vegetation,
      config.chunkSize,
      config.seaLevel
    );
    this.props = new PropPlacementGenerator(
      this.seeds,
      config.props,
      config.chunkSize,
      config.seaLevel
    );
  }

  /** Reserves a spatial footprint for future settlements, sects, ruins, or dungeons. */
  reserveFeature(reservation: WorldFeatureReservation): void {
    this.reservations.push(reservation);
  }

  /** Lists all reserved world feature footprints. */
  getReservations(): readonly WorldFeatureReservation[] {
    return this.reservations;
  }
}
