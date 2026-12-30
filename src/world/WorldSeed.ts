import type { WorldRandomDomain } from './WorldTypes';

/**
 * Deterministic seeded random number utilities for procedural world generation.
 *
 * Determinism scope:
 * - Same world seed, configuration, and JS runtime version produce identical
 *   integer sequences, chunk outputs, and feature placements regardless of
 *   chunk generation order.
 * - No `Math.random()` is used anywhere in world generation code.
 * - Bitwise cross-platform floating-point determinism across different CPU
 *   architectures or JS engine implementations is NOT claimed because
 *   transcendental functions (`Math.sin`, `Math.cos`, `Math.pow`) follow
 *   implementation-defined ULP bounds in ECMAScript.
 */

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

const DOMAIN_SALT: Readonly<Record<WorldRandomDomain, number>> = Object.freeze({
  terrain: 0x13579bdf,
  biomes: 0x2468ace1,
  vegetation: 0x3c6ef372,
  props: 0x517cc1b7,
  water: 0x6a09e667,
  settlements: 0x9e3779b9,
  weather: 0xbb67ae85,
  fx: 0x85ebca6b
});

/**
 * Hashes an arbitrary string seed into an unsigned 32-bit integer (FNV-1a).
 */
export function hashSeedString(seed: string): number {
  let hash = FNV_OFFSET_BASIS >>> 0;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Mixes a 32-bit integer with strong avalanche properties (MurmurHash3 finalizer).
 */
export function avalanche32(value: number): number {
  let h = value | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Deterministically combines a base seed with integer coordinates/salts.
 * Order-sensitive so (cx, cz) !== (cz, cx).
 */
export function hashCoords(
  baseSeed: number,
  x: number,
  z: number,
  salt = 0
): number {
  let h = (baseSeed ^ avalanche32(salt)) >>> 0;
  h = avalanche32(h ^ Math.imul(x | 0, 0x27d4eb2d));
  h = avalanche32(h ^ Math.imul(z | 0, 0x165667b1));
  return h >>> 0;
}

/**
 * Deterministically hashes 3D integer grid coordinates with a base seed.
 */
export function hashCoords3D(
  baseSeed: number,
  x: number,
  y: number,
  z: number
): number {
  let h = avalanche32(baseSeed ^ Math.imul(x | 0, 0x27d4eb2d));
  h = avalanche32(h ^ Math.imul(y | 0, 0x9e3779b1));
  h = avalanche32(h ^ Math.imul(z | 0, 0x165667b1));
  return h >>> 0;
}

/**
 * Fast, high-quality 32-bit deterministic PRNG (Mulberry32).
 * Period: 2^32. Passes standard statistical uniformity tests for procedural placement.
 */
export class SeededRandom {
  readonly initialSeed: number;
  private state: number;

  constructor(seed: number | string) {
    const numeric = typeof seed === 'string' ? hashSeedString(seed) : seed >>> 0;
    this.initialSeed = numeric;
    this.state = numeric;
  }

  /** Returns a pseudo-random float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a float in [min, max). */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns an integer in [min, max] (inclusive). */
  int(min: number, max: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi <= lo) return lo;
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  /** Returns true with the given probability in [0, 1]. */
  chance(probability: number): boolean {
    if (probability <= 0) return false;
    if (probability >= 1) return true;
    return this.next() < probability;
  }

  /** Picks one element uniformly from a non-empty array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array.');
    }
    return items[Math.floor(this.next() * items.length)];
  }

  /** Picks an element using non-negative relative weights. */
  weightedPick<T>(items: readonly T[], weights: readonly number[]): T {
    if (items.length === 0 || items.length !== weights.length) {
      throw new Error('weightedPick requires non-empty arrays of equal length.');
    }
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      total += Math.max(0, weights[i]);
    }
    if (total <= 0) {
      return items[0];
    }
    let cursor = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      cursor -= Math.max(0, weights[i]);
      if (cursor <= 0) {
        return items[i];
      }
    }
    return items[items.length - 1];
  }

  /** Derives an independent child PRNG without consuming this stream unpredictably. */
  fork(salt: number | string): SeededRandom {
    const saltNum = typeof salt === 'string' ? hashSeedString(salt) : salt >>> 0;
    return new SeededRandom(avalanche32(this.initialSeed ^ avalanche32(saltNum)));
  }

  /** Resets this stream back to its initial seed. */
  reset(): void {
    this.state = this.initialSeed;
  }
}

/**
 * Provides independent, reproducible random seeds and chunk-scoped PRNG streams
 * for each subsystem so changes in vegetation never alter terrain or biomes.
 */
export class WorldSeedStreams {
  readonly seedString: string;
  readonly rootSeed: number;
  private readonly domainSeeds: Readonly<Record<WorldRandomDomain, number>>;

  constructor(seed: string) {
    this.seedString = seed;
    this.rootSeed = hashSeedString(seed);
    this.domainSeeds = Object.freeze({
      terrain: avalanche32(this.rootSeed ^ DOMAIN_SALT.terrain),
      biomes: avalanche32(this.rootSeed ^ DOMAIN_SALT.biomes),
      vegetation: avalanche32(this.rootSeed ^ DOMAIN_SALT.vegetation),
      props: avalanche32(this.rootSeed ^ DOMAIN_SALT.props),
      water: avalanche32(this.rootSeed ^ DOMAIN_SALT.water),
      settlements: avalanche32(this.rootSeed ^ DOMAIN_SALT.settlements),
      weather: avalanche32(this.rootSeed ^ DOMAIN_SALT.weather),
      fx: avalanche32(this.rootSeed ^ DOMAIN_SALT.fx)
    });
  }

  /** Returns the stable 32-bit seed assigned to a subsystem domain. */
  getDomainSeed(domain: WorldRandomDomain): number {
    return this.domainSeeds[domain];
  }

  /** Creates a fresh independent PRNG for a subsystem domain. */
  createStream(domain: WorldRandomDomain): SeededRandom {
    return new SeededRandom(this.domainSeeds[domain]);
  }

  /**
   * Creates a fresh chunk-scoped PRNG that depends ONLY on
   * (world seed, domain, chunk cx, chunk cz, optional salt).
   * Guarantees identical chunk generation regardless of load order.
   */
  getChunkStream(
    domain: WorldRandomDomain,
    cx: number,
    cz: number,
    salt = 0
  ): SeededRandom {
    return new SeededRandom(
      hashCoords(this.domainSeeds[domain], cx, cz, salt)
    );
  }

  /** Returns a deterministic float in [0, 1) for a specific world cell/feature. */
  sampleUnit(
    domain: WorldRandomDomain,
    x: number,
    z: number,
    salt = 0
  ): number {
    return hashCoords(this.domainSeeds[domain], x, z, salt) / 4294967296;
  }
}
