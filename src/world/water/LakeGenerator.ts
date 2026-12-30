import * as THREE from 'three';
import type { HeightModifier } from '../terrain/TerrainConfig';
import type { HeightmapGenerator } from '../terrain/HeightmapGenerator';
import { smoothstep } from '../WorldCoordinates';
import type { SeededRandom } from '../WorldSeed';
import type { LakeDefinition } from './WaterTypes';

/**
 * Deterministically places lake basins in lower terrain regions and provides
 * smooth basin-carving `HeightModifier`s plus standalone water disc geometry.
 */
export class LakeGenerator {
  generateLakes(
    rng: SeededRandom,
    heightGen: HeightmapGenerator,
    seaLevel: number,
    maxLakes: number,
    searchRadius: number
  ): LakeDefinition[] {
    const lakes: LakeDefinition[] = [];
    if (maxLakes <= 0) {
      return lakes;
    }

    const attempts = maxLakes * 16;
    for (let i = 0; i < attempts && lakes.length < maxLakes; i++) {
      const angle = rng.next() * Math.PI * 2;
      const dist = Math.sqrt(rng.next()) * searchRadius;
      const cx = Math.cos(angle) * dist;
      const cz = Math.sin(angle) * dist;
      const radius = rng.range(18, 36);

      // Keep lakes spaced cleanly apart
      let overlaps = false;
      for (const existing of lakes) {
        const minDist = existing.radius + radius + 24;
        if (Math.hypot(cx - existing.centerX, cz - existing.centerZ) < minDist) {
          overlaps = true;
          break;
        }
      }
      if (overlaps) continue;

      const groundY = heightGen.sampleBaseHeight(cx, cz);
      // Prefer placing lakes in natural lowlands & valleys near or slightly above sea level
      if (groundY > seaLevel + 9) continue;

      const waterLevel = Math.max(seaLevel, groundY - 0.35);
      lakes.push({
        id: `lake_${lakes.length}`,
        centerX: cx,
        centerZ: cz,
        radius,
        waterLevel,
        depth: rng.range(2.6, 5.2),
        rimBlend: rng.range(10, 18)
      });
    }

    // Guarantee at least one scenic lake near the starter view if none matched elevation filter
    if (lakes.length === 0) {
      const cx = 24;
      const cz = -20;
      const groundY = heightGen.sampleBaseHeight(cx, cz);
      const waterLevel = Math.max(seaLevel, groundY - 0.8);
      lakes.push({
        id: 'lake_0',
        centerX: cx,
        centerZ: cz,
        radius: 26,
        waterLevel,
        depth: 3.8,
        rimBlend: 14
      });
    }

    return lakes;
  }

  /** Creates a deterministic `HeightModifier` carving smooth depressions for all lakes. */
  createCarvingModifier(lakes: readonly LakeDefinition[]): HeightModifier {
    return (worldX: number, worldZ: number, baseHeight: number): number => {
      let h = baseHeight;
      for (let i = 0; i < lakes.length; i++) {
        const lake = lakes[i];
        const dist = Math.hypot(worldX - lake.centerX, worldZ - lake.centerZ);
        const outer = lake.radius + lake.rimBlend;
        if (dist >= outer) continue;

        const targetBed = lake.waterLevel - lake.depth;
        const t = 1 - smoothstep(lake.radius * 0.45, outer, dist);
        // Carve gently down below water level while keeping surrounding banks natural
        if (h > targetBed) {
          h = h + (targetBed - h) * t;
        }
      }
      return h;
    };
  }

  /** Builds a standalone water surface mesh geometry for a lake. */
  buildLakeGeometry(lake: LakeDefinition): THREE.BufferGeometry {
    const segments = 32;
    const geometry = new THREE.CircleGeometry(lake.radius + lake.rimBlend * 0.35, segments);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(lake.centerX, lake.waterLevel, lake.centerZ);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }

  /** Tests whether a world XZ coordinate sits within any lake footprint. */
  isPointInLake(lakes: readonly LakeDefinition[], worldX: number, worldZ: number): boolean {
    for (let i = 0; i < lakes.length; i++) {
      const lake = lakes[i];
      const pad = 2.0;
      if (Math.hypot(worldX - lake.centerX, worldZ - lake.centerZ) <= lake.radius + pad) {
        return true;
      }
    }
    return false;
  }
}
