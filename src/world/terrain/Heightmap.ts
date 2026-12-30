import { clamp, lerp } from '../WorldCoordinates';

/**
 * Row-major float heightmap grid spanning a square world-space region.
 * Grid has `size = resolution + 1` vertices per side.
 * Vertex `(ix, iz)` corresponds to:
 *   worldX = originX + (ix / resolution) * worldSize
 *   worldZ = originZ + (iz / resolution) * worldSize
 */
export class Heightmap {
  readonly resolution: number;
  readonly side: number;
  readonly worldSize: number;
  readonly originX: number;
  readonly originZ: number;
  readonly data: Float32Array;
  minHeight = Infinity;
  maxHeight = -Infinity;

  constructor(
    resolution: number,
    worldSize: number,
    originX: number,
    originZ: number,
    data?: Float32Array
  ) {
    if (!Number.isInteger(resolution) || resolution < 1) {
      throw new Error(`Invalid heightmap resolution: ${resolution}`);
    }
    this.resolution = resolution;
    this.side = resolution + 1;
    this.worldSize = worldSize;
    this.originX = originX;
    this.originZ = originZ;

    const expected = this.side * this.side;
    if (data && data.length !== expected) {
      throw new Error(`Heightmap data length mismatch: expected ${expected}, got ${data.length}`);
    }
    this.data = data ?? new Float32Array(expected);

    if (data) {
      this.recomputeRange();
    }
  }

  /** Converts grid indices `(ix, iz)` into flat buffer index. */
  index(ix: number, iz: number): number {
    return iz * this.side + ix;
  }

  /** Reads elevation at integer grid indices (clamped to grid bounds). */
  get(ix: number, iz: number): number {
    const cx = clamp(ix, 0, this.resolution);
    const cz = clamp(iz, 0, this.resolution);
    return this.data[cz * this.side + cx];
  }

  /** Writes elevation at integer grid indices and updates cached bounds. */
  set(ix: number, iz: number, height: number): void {
    this.data[iz * this.side + ix] = height;
    if (height < this.minHeight) this.minHeight = height;
    if (height > this.maxHeight) this.maxHeight = height;
  }

  /** Recomputes cached min/max elevation range after bulk edits. */
  recomputeRange(): void {
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < this.data.length; i++) {
      const h = this.data[i];
      if (h < min) min = h;
      if (h > max) max = h;
    }
    this.minHeight = min;
    this.maxHeight = max;
  }

  /** Bilinearly samples height at normalized local coordinates `u, v in [0, 1]`. */
  sampleNormalized(u: number, v: number): number {
    const gx = clamp(u, 0, 1) * this.resolution;
    const gz = clamp(v, 0, 1) * this.resolution;

    const x0 = Math.floor(gx);
    const z0 = Math.floor(gz);
    const x1 = Math.min(x0 + 1, this.resolution);
    const z1 = Math.min(z0 + 1, this.resolution);

    const tx = gx - x0;
    const tz = gz - z0;

    const h00 = this.get(x0, z0);
    const h10 = this.get(x1, z0);
    const h01 = this.get(x0, z1);
    const h11 = this.get(x1, z1);

    return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
  }

  /** Bilinearly samples height at world XZ coordinates (clamped to heightmap bounds). */
  sampleWorld(worldX: number, worldZ: number): number {
    const u = (worldX - this.originX) / this.worldSize;
    const v = (worldZ - this.originZ) / this.worldSize;
    return this.sampleNormalized(u, v);
  }

  /** Computes average elevation across all grid vertices. */
  getMeanHeight(): number {
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) {
      sum += this.data[i];
    }
    return this.data.length > 0 ? sum / this.data.length : 0;
  }
}
