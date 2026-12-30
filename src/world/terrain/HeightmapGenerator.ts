import { clamp, smoothstep } from '../WorldCoordinates';
import { hashCoords } from '../WorldSeed';
import { Heightmap } from './Heightmap';
import type { HeightModifier, TerrainConfig } from './TerrainConfig';

/**
 * Deterministic 2D gradient noise (Perlin-style) + fractal Brownian motion (fBm)
 * + ridged multifractal + valley depression synthesis.
 *
 * Uses zero `Math.random()` calls and depends strictly on `(seed, worldX, worldZ)`
 * so every chunk produces seamless boundaries regardless of generation order.
 */

const GRAD_COUNT = 16;
const GRADIENTS: ReadonlyArray<readonly [number, number]> = Array.from(
  { length: GRAD_COUNT },
  (_, i) => {
    const angle = (i / GRAD_COUNT) * Math.PI * 2;
    return [Math.cos(angle), Math.sin(angle)] as const;
  }
);

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function gradDot(seed: number, ix: number, iz: number, dx: number, dz: number): number {
  const hash = hashCoords(seed, ix, iz, 0x9e37);
  const g = GRADIENTS[hash & (GRAD_COUNT - 1)];
  return g[0] * dx + g[1] * dz;
}

/** Deterministic 2D gradient noise returning roughly [-1, 1]. */
export function gradientNoise2D(seed: number, x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);

  const fx = x - ix;
  const fz = z - iz;

  const u = fade(fx);
  const v = fade(fz);

  const n00 = gradDot(seed, ix, iz, fx, fz);
  const n10 = gradDot(seed, ix + 1, iz, fx - 1, fz);
  const n01 = gradDot(seed, ix, iz + 1, fx, fz - 1);
  const n11 = gradDot(seed, ix + 1, iz + 1, fx - 1, fz - 1);

  const nx0 = n00 + u * (n10 - n00);
  const nx1 = n01 + u * (n11 - n01);

  return nx0 + v * (nx1 - nx0);
}

/** Multi-octave fractal Brownian motion returning approximately [-1, 1]. */
export function fbm2D(
  seed: number,
  x: number,
  z: number,
  octaves: number,
  frequency: number,
  persistence: number,
  lacunarity: number
): number {
  let sum = 0;
  let amp = 1;
  let freq = frequency;
  let norm = 0;

  for (let o = 0; o < octaves; o++) {
    const octaveSeed = seed + Math.imul(o + 1, 0x45d9f3b);
    sum += gradientNoise2D(octaveSeed, x * freq, z * freq) * amp;
    norm += amp;
    amp *= persistence;
    freq *= lacunarity;
  }

  return norm > 0 ? sum / norm : 0;
}

/** Ridged multifractal noise returning [0, 1] with sharp mountain crests. */
export function ridgedNoise2D(
  seed: number,
  x: number,
  z: number,
  octaves: number,
  frequency: number,
  persistence: number,
  lacunarity: number
): number {
  let sum = 0;
  let amp = 1;
  let freq = frequency;
  let norm = 0;
  let weight = 1;

  for (let o = 0; o < octaves; o++) {
    const octaveSeed = seed + Math.imul(o + 17, 0x27d4eb2d);
    let signal = 1 - Math.abs(gradientNoise2D(octaveSeed, x * freq, z * freq));
    signal *= signal;
    signal *= weight;
    weight = clamp(signal * 1.8, 0.15, 1.0);
    sum += signal * amp;
    norm += amp;
    amp *= persistence;
    freq *= lacunarity;
  }

  return norm > 0 ? clamp(sum / norm, 0, 1) : 0;
}

/**
 * Generates seamless continuous terrain elevation and chunk heightmaps.
 */
export class HeightmapGenerator {
  readonly seed: number;
  readonly config: TerrainConfig;
  private readonly modifiers: HeightModifier[] = [];

  private readonly baseSeed: number;
  private readonly ridgeSeed: number;
  private readonly valleySeed: number;
  private readonly continentalSeed: number;

  constructor(seed: number, config: TerrainConfig) {
    this.seed = seed >>> 0;
    this.config = config;

    this.baseSeed = (this.seed ^ 0x1a2b3c4d) >>> 0;
    this.ridgeSeed = (this.seed ^ 0x5f6e7d8c) >>> 0;
    this.valleySeed = (this.seed ^ 0x9b8a7c6d) >>> 0;
    this.continentalSeed = (this.seed ^ 0x33445566) >>> 0;
  }

  /** Registers a deterministic elevation modifier (e.g., lake basin, river bed, sect plateau). */
  addModifier(modifier: HeightModifier): () => void {
    this.modifiers.push(modifier);
    return () => {
      const idx = this.modifiers.indexOf(modifier);
      if (idx >= 0) {
        this.modifiers.splice(idx, 1);
      }
    };
  }

  /** Removes all registered modifiers. */
  clearModifiers(): void {
    this.modifiers.length = 0;
  }

  /** Evaluates the pure procedural height (before registered modifiers) at world XZ. */
  sampleBaseHeight(worldX: number, worldZ: number): number {
    const c = this.config;

    // Broad continental envelope creates rolling lowlands alongside towering ranges
    const continent =
      0.5 + 0.5 * fbm2D(this.continentalSeed, worldX, worldZ, 3, c.frequency * 0.28, 0.5, 2.0);
    const mountainMask = smoothstep(0.38, 0.78, continent);

    // Base rolling terrain fBm
    const rolling = fbm2D(
      this.baseSeed,
      worldX,
      worldZ,
      c.octaves,
      c.frequency,
      c.persistence,
      c.lacunarity
    );

    // Ridged mountain chains modulated by continental mask
    const ridge = ridgedNoise2D(
      this.ridgeSeed,
      worldX,
      worldZ,
      Math.max(3, c.octaves - 1),
      c.ridgeFrequency,
      0.52,
      2.1
    );

    // Valley carving using absolute low-frequency noise (rivers & basins love these)
    const valleyNoise = Math.abs(
      fbm2D(this.valleySeed, worldX, worldZ, 2, c.valleyFrequency, 0.5, 2.0)
    );
    const valleyCarve = (1 - smoothstep(0.02, 0.34, valleyNoise)) * c.valleyStrength;

    let height = c.baseElevation;
    height += rolling * c.amplitude * (0.42 + 0.35 * continent);
    height += ridge * c.amplitude * c.ridgeWeight * mountainMask * 1.45;
    height -= valleyCarve * c.amplitude * 0.42;

    return clamp(height, c.minElevation, c.maxElevation);
  }

  /** Evaluates the final world elevation (including modifiers such as water carving). */
  sampleHeight(worldX: number, worldZ: number): number {
    let h = this.sampleBaseHeight(worldX, worldZ);
    for (let i = 0; i < this.modifiers.length; i++) {
      h = this.modifiers[i](worldX, worldZ, h);
    }
    return clamp(h, this.config.minElevation, this.config.maxElevation);
  }

  /** Generates a chunk heightmap at the requested resolution. */
  generateChunkHeightmap(
    cx: number,
    cz: number,
    resolution: number = this.config.heightmapResolution
  ): Heightmap {
    const worldSize = this.config.chunkSize;
    const originX = cx * worldSize;
    const originZ = cz * worldSize;
    const map = new Heightmap(resolution, worldSize, originX, originZ);
    const step = worldSize / resolution;

    for (let iz = 0; iz <= resolution; iz++) {
      const worldZ = originZ + iz * step;
      for (let ix = 0; ix <= resolution; ix++) {
        const worldX = originX + ix * step;
        map.set(ix, iz, this.sampleHeight(worldX, worldZ));
      }
    }

    return map;
  }
}
