import * as THREE from 'three';
import type { HeightModifier } from '../terrain/TerrainConfig';
import type { HeightmapGenerator } from '../terrain/HeightmapGenerator';
import { smoothstep } from '../WorldCoordinates';
import type { SeededRandom } from '../WorldSeed';
import type { RiverDefinition, RiverPoint } from './WaterTypes';

/**
 * Generates downhill meandering river paths starting from elevated terrain
 * and provides smooth channel-carving modifiers plus ribbon surface meshes.
 */
export class RiverGenerator {
  generateRivers(
    rng: SeededRandom,
    heightGen: HeightmapGenerator,
    seaLevel: number,
    maxRivers: number,
    searchRadius: number
  ): RiverDefinition[] {
    const rivers: RiverDefinition[] = [];
    if (maxRivers <= 0) {
      return rivers;
    }

    const attempts = maxRivers * 20;
    for (let i = 0; i < attempts && rivers.length < maxRivers; i++) {
      const angle = rng.next() * Math.PI * 2;
      const dist = rng.range(searchRadius * 0.35, searchRadius * 0.9);
      let x = Math.cos(angle) * dist;
      let z = Math.sin(angle) * dist;
      const startY = heightGen.sampleBaseHeight(x, z);

      // Start rivers on hillsides/mountains well above sea level
      if (startY < seaLevel + 7) {
        continue;
      }

      const points: RiverPoint[] = [];
      let dirX = -x / Math.max(1, Math.hypot(x, z));
      let dirZ = -z / Math.max(1, Math.hypot(x, z));
      let waterY = startY - 0.6;
      const stepDist = 10;
      const maxSteps = 26;

      for (let s = 0; s < maxSteps; s++) {
        const progress = s / maxSteps;
        const width = 4.2 + progress * 5.8;
        const depth = 1.15 + progress * 0.95;

        points.push({
          position: { x, y: Math.max(seaLevel, waterY), z },
          width,
          depth
        });

        if (waterY <= seaLevel + 0.1 && s >= 6) {
          break;
        }

        // Follow local downhill gradient blended with inertia for smooth natural curves
        const eps = 4.0;
        const hL = heightGen.sampleBaseHeight(x - eps, z);
        const hR = heightGen.sampleBaseHeight(x + eps, z);
        const hD = heightGen.sampleBaseHeight(x, z - eps);
        const hU = heightGen.sampleBaseHeight(x, z + eps);

        let gx = hL - hR;
        let gz = hD - hU;
        const gLen = Math.hypot(gx, gz);
        if (gLen > 1e-4) {
          gx /= gLen;
          gz /= gLen;
          dirX = dirX * 0.58 + gx * 0.42;
          dirZ = dirZ * 0.58 + gz * 0.42;
        }

        // Add subtle seeded lateral meander
        const meander = (rng.next() - 0.5) * 0.28;
        const perpX = -dirZ;
        const perpZ = dirX;
        dirX += perpX * meander;
        dirZ += perpZ * meander;

        const dLen = Math.hypot(dirX, dirZ);
        if (dLen > 1e-4) {
          dirX /= dLen;
          dirZ /= dLen;
        }

        x += dirX * stepDist;
        z += dirZ * stepDist;

        const nextTerrain = heightGen.sampleBaseHeight(x, z);
        // Never flow uphill
        waterY = Math.min(waterY - 0.18, nextTerrain - 0.45);
      }

      if (points.length >= 6) {
        rivers.push({
          id: `river_${rivers.length}`,
          points,
          maxWidth: points[points.length - 1].width
        });
      }
    }

    return rivers;
  }

  /** Creates a `HeightModifier` carving gentle beds underneath each river ribbon. */
  createCarvingModifier(rivers: readonly RiverDefinition[]): HeightModifier {
    return (worldX: number, worldZ: number, baseHeight: number): number => {
      let h = baseHeight;
      for (let r = 0; r < rivers.length; r++) {
        const pts = rivers[r].points;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const outer = p.width * 1.15;
          const dx = worldX - p.position.x;
          const dz = worldZ - p.position.z;
          const distSq = dx * dx + dz * dz;
          if (distSq >= outer * outer) continue;

          const dist = Math.sqrt(distSq);
          const t = 1 - smoothstep(p.width * 0.35, outer, dist);
          const bedY = p.position.y - p.depth;
          if (h > bedY) {
            h = h + (bedY - h) * t;
          }
        }
      }
      return h;
    };
  }

  /** Builds a smooth triangle-strip ribbon mesh along a river's control points. */
  buildRiverGeometry(river: RiverDefinition): THREE.BufferGeometry {
    const pts = river.points;
    const count = pts.length;
    const positions = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const indices = new Uint16Array((count - 1) * 6);

    for (let i = 0; i < count; i++) {
      const curr = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(count - 1, i + 1)];

      let tx = next.position.x - prev.position.x;
      let tz = next.position.z - prev.position.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;

      // Perpendicular across river width on XZ plane
      const nx = -tz;
      const nz = tx;
      const halfW = curr.width * 0.56;

      const vLeft = i * 2;
      const vRight = vLeft + 1;

      positions[vLeft * 3] = curr.position.x + nx * halfW;
      positions[vLeft * 3 + 1] = curr.position.y;
      positions[vLeft * 3 + 2] = curr.position.z + nz * halfW;

      positions[vRight * 3] = curr.position.x - nx * halfW;
      positions[vRight * 3 + 1] = curr.position.y;
      positions[vRight * 3 + 2] = curr.position.z - nz * halfW;

      const vCoord = i / Math.max(1, count - 1);
      uvs[vLeft * 2] = 0;
      uvs[vLeft * 2 + 1] = vCoord;
      uvs[vRight * 2] = 1;
      uvs[vRight * 2 + 1] = vCoord;
    }

    let iPtr = 0;
    for (let i = 0; i < count - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;

      indices[iPtr++] = a;
      indices[iPtr++] = c;
      indices[iPtr++] = b;

      indices[iPtr++] = b;
      indices[iPtr++] = c;
      indices[iPtr++] = d;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }

  /** Tests whether a world XZ coordinate falls inside any river channel footprint. */
  isPointInRiver(rivers: readonly RiverDefinition[], worldX: number, worldZ: number): boolean {
    for (let r = 0; r < rivers.length; r++) {
      const pts = rivers[r].points;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const rad = p.width * 0.65;
        const dx = worldX - p.position.x;
        const dz = worldZ - p.position.z;
        if (dx * dx + dz * dz <= rad * rad) {
          return true;
        }
      }
    }
    return false;
  }
}
