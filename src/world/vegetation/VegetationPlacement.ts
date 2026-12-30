import type { BiomeGenerator } from '../biomes/BiomeGenerator';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import type { SeededRandom } from '../WorldSeed';
import type { VegetationInstance, VegetationRule } from './VegetationTypes';

/** Checks minimum XZ spacing against already-accepted positions. */
function isSpacedApart(
  x: number,
  z: number,
  minSpacingSq: number,
  existing: readonly VegetationInstance[]
): boolean {
  for (let i = 0; i < existing.length; i++) {
    const p = existing[i].position;
    const dx = x - p.x;
    const dz = z - p.z;
    if (dx * dx + dz * dz < minSpacingSq) {
      return false;
    }
  }
  return true;
}

/**
 * Generates deterministic, biome-aware, slope/elevation-filtered placements
 * inside a chunk's XZ footprint using a chunk-scoped `SeededRandom`.
 */
export function generateCategoryPlacements(
  rule: VegetationRule,
  cx: number,
  cz: number,
  chunkSize: number,
  seaLevel: number,
  maxCount: number,
  densityScale: number,
  terrain: TerrainGenerator,
  biomes: BiomeGenerator,
  rng: SeededRandom,
  blockedPositions?: readonly VegetationInstance[],
  isWaterAt?: (worldX: number, worldZ: number) => boolean
): VegetationInstance[] {
  if (maxCount <= 0 || densityScale <= 0) {
    return [];
  }

  const originX = cx * chunkSize;
  const originZ = cz * chunkSize;
  const minSpacingSq = rule.minSpacing * rule.minSpacing;
  const attempts = Math.ceil(maxCount * 2.4);
  const results: VegetationInstance[] = [];

  for (let i = 0; i < attempts && results.length < maxCount; i++) {
    const worldX = originX + rng.next() * chunkSize;
    const worldZ = originZ + rng.next() * chunkSize;

    // Avoid spawning vegetation directly inside lakes or river channels
    if (isWaterAt?.(worldX, worldZ)) {
      continue;
    }

    const surface = terrain.sampleSurface(worldX, worldZ);
    const heightAboveWater = surface.y - seaLevel;

    if (
      heightAboveWater < rule.minHeightAboveWater ||
      heightAboveWater > rule.maxHeightAboveWater
    ) {
      continue;
    }

    if (surface.slopeRadians > rule.maxSlopeRadians) {
      continue;
    }

    const { biome } = biomes.classifyWorld(
      worldX,
      surface.y,
      worldZ,
      surface.slopeFactor,
      seaLevel
    );

    const biomeDensity =
      rule.kind === 'tree'
        ? biome.foliage.treeDensity
        : rule.kind === 'bush'
          ? biome.foliage.bushDensity
          : biome.foliage.grassDensity;

    if (!rng.chance(Math.min(1, biomeDensity * densityScale))) {
      continue;
    }

    if (!isSpacedApart(worldX, worldZ, minSpacingSq, results)) {
      continue;
    }

    if (blockedPositions && !isSpacedApart(worldX, worldZ, 2.2 * 2.2, blockedPositions)) {
      continue;
    }

    const scale = rng.range(rule.minScale, rule.maxScale);
    const tint =
      rule.kind === 'tree'
        ? biome.foliage.canopyTint
        : rule.kind === 'bush'
          ? biome.foliage.canopyTint
          : biome.foliage.grassTint;

    results.push({
      kind: rule.kind,
      position: {
        x: worldX,
        y: surface.y - rule.sinkDepth * scale,
        z: worldZ
      },
      rotationY: rng.next() * Math.PI * 2,
      tiltX: rng.range(-0.06, 0.06),
      tiltZ: rng.range(-0.06, 0.06),
      scale,
      tint,
      biomeId: biome.id
    });
  }

  return results;
}
