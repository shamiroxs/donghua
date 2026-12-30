import type { WorldVec3 } from '../WorldTypes';
import type { HeightmapGenerator } from './HeightmapGenerator';

/** Complete terrain surface sample at a world XZ coordinate. */
export interface TerrainSample {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly normal: WorldVec3;
  /** Surface slope in radians (0 = perfectly flat, PI/2 = vertical cliff). */
  readonly slopeRadians: number;
  /** Normalized slope factor in [0, 1] (`1 - normal.y`). */
  readonly slopeFactor: number;
}

/**
 * Stateless sampling utilities for querying continuous terrain height,
 * surface normals, and slope angles at any world XZ coordinate.
 */
export class TerrainSampling {
  constructor(
    private readonly heightGen: HeightmapGenerator,
    private readonly normalStep = 1.0
  ) {}

  /** Returns terrain elevation in world meters at `(worldX, worldZ)`. */
  getHeight(worldX: number, worldZ: number): number {
    return this.heightGen.sampleHeight(worldX, worldZ);
  }

  /** Returns terrain elevation prior to water/feature modifiers. */
  getBaseHeight(worldX: number, worldZ: number): number {
    return this.heightGen.sampleBaseHeight(worldX, worldZ);
  }

  /**
   * Computes a unit surface normal using central finite differences.
   * Consistent across chunk borders with no seam artifacts.
   */
  getNormal(worldX: number, worldZ: number, step = this.normalStep): WorldVec3 {
    const hL = this.heightGen.sampleHeight(worldX - step, worldZ);
    const hR = this.heightGen.sampleHeight(worldX + step, worldZ);
    const hD = this.heightGen.sampleHeight(worldX, worldZ - step);
    const hU = this.heightGen.sampleHeight(worldX, worldZ + step);

    // Right-handed Y-up: tangentX = (2s, hR-hL, 0), tangentZ = (0, hU-hD, 2s)
    // normal = tangentZ x tangentX = (hL - hR, 2s, hD - hU)
    const nx = hL - hR;
    const ny = 2 * step;
    const nz = hD - hU;
    const invLen = 1 / Math.hypot(nx, ny, nz);

    return {
      x: nx * invLen,
      y: ny * invLen,
      z: nz * invLen
    };
  }

  /** Returns slope angle in radians (0 = flat). */
  getSlopeRadians(worldX: number, worldZ: number, step = this.normalStep): number {
    const n = this.getNormal(worldX, worldZ, step);
    return Math.acos(Math.max(-1, Math.min(1, n.y)));
  }

  /** Returns full surface sample including height, normal, and slope. */
  sample(worldX: number, worldZ: number, step = this.normalStep): TerrainSample {
    const y = this.heightGen.sampleHeight(worldX, worldZ);
    const normal = this.getNormal(worldX, worldZ, step);
    const nyClamped = Math.max(-1, Math.min(1, normal.y));
    return {
      x: worldX,
      y,
      z: worldZ,
      normal,
      slopeRadians: Math.acos(nyClamped),
      slopeFactor: 1 - nyClamped
    };
  }
}
