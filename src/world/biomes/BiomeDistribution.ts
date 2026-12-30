import { fbm2D } from '../terrain/HeightmapGenerator';
import { clamp } from '../WorldCoordinates';
import type { ClimateSample } from './BiomeTypes';

/**
 * Deterministic climate field synthesizer generating smooth temperature and
 * moisture maps independently of terrain height noise.
 */
export class BiomeDistribution {
  private readonly tempSeed: number;
  private readonly moistureSeed: number;

  constructor(
    seed: number,
    private readonly temperatureFrequency = 0.0022,
    private readonly moistureFrequency = 0.0026
  ) {
    this.tempSeed = (seed ^ 0x4f1bbcdc) >>> 0;
    this.moistureSeed = (seed ^ 0x7f4a7c15) >>> 0;
  }

  /**
   * Samples normalized climate values `(temperature, moisture)` in `[0, 1]`
   * combining low-frequency noise with realistic altitude lapse rate cooling.
   */
  sampleClimate(
    worldX: number,
    elevation: number,
    worldZ: number,
    slopeFactor: number,
    seaLevel: number
  ): ClimateSample {
    const relativeElevation = elevation - seaLevel;

    // Raw continental temperature noise mapped into [0.15, 0.95]
    const rawTemp =
      0.55 +
      0.45 *
        fbm2D(
          this.tempSeed,
          worldX,
          worldZ,
          3,
          this.temperatureFrequency,
          0.5,
          2.0
        );

    // Elevation lapse rate cools mountain peaks into alpine/snow zones
    const elevationCooling = clamp(Math.max(0, relativeElevation) / 42, 0, 0.62);
    const temperature = clamp(rawTemp - elevationCooling, 0, 1);

    // Moisture noise mapped into [0.05, 0.95]
    const rawMoisture =
      0.52 +
      0.5 *
        fbm2D(
          this.moistureSeed,
          worldX,
          worldZ,
          3,
          this.moistureFrequency,
          0.5,
          2.0
        );
    const moisture = clamp(rawMoisture, 0, 1);

    return {
      elevation,
      relativeElevation,
      temperature,
      moisture,
      slopeFactor: clamp(slopeFactor, 0, 1)
    };
  }
}
