import type { WorldLodSettings } from '../WorldConfig';

/**
 * Distance-based terrain LOD selector with hysteresis to avoid rapid flipping
 * when the camera hovers near a distance boundary.
 */
export class TerrainLOD {
  readonly resolutions: readonly number[];
  readonly distances: readonly number[];
  readonly hysteresis: number;

  constructor(settings: WorldLodSettings, hysteresis = 12) {
    this.resolutions = settings.resolutions;
    this.distances = settings.distances;
    this.hysteresis = Math.max(0, hysteresis);
  }

  /** Total number of configured LOD tiers. */
  get levelCount(): number {
    return this.resolutions.length;
  }

  /** Returns mesh segment count per side for a given LOD level index. */
  getResolution(lod: number): number {
    const idx = Math.max(0, Math.min(this.resolutions.length - 1, lod));
    return this.resolutions[idx];
  }

  /**
   * Selects the target LOD index for a camera-to-chunk-center distance.
   * When `currentLod` is supplied, applies hysteresis padding so chunks
   * do not oscillate between adjacent LODs on small camera movements.
   */
  selectLod(distanceMeters: number, currentLod?: number): number {
    const last = this.distances.length - 1;
    let raw = last;

    for (let i = 0; i <= last; i++) {
      if (distanceMeters <= this.distances[i]) {
        raw = i;
        break;
      }
    }

    if (currentLod === undefined || raw === currentLod) {
      return raw;
    }

    // Moving to lower detail (higher index): require crossing distance + hysteresis
    if (raw > currentLod) {
      const threshold = this.distances[currentLod] + this.hysteresis;
      return distanceMeters > threshold ? raw : currentLod;
    }

    // Moving to higher detail (lower index): require crossing distance - hysteresis
    const threshold = this.distances[currentLod - 1] - this.hysteresis;
    return distanceMeters < threshold ? raw : currentLod;
  }
}
