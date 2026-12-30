import * as THREE from 'three';
import type { Heightmap } from './Heightmap';
import type { TerrainSampling } from './TerrainSampling';

/** RGB color triplet with components in linear/sRGB [0, 1]. */
export interface TerrainVertexColor {
  r: number;
  g: number;
  b: number;
}

/** Callback computing vertex color from continuous world position, height, normal, and slope. */
export type TerrainColorSampler = (
  worldX: number,
  worldY: number,
  worldZ: number,
  slopeFactor: number
) => TerrainVertexColor;

/**
 * Builds indexed Three.js `BufferGeometry` meshes from `Heightmap` data.
 *
 * Key properties:
 * - Vertices are emitted in chunk-local XZ coordinates `[0, chunkSize]` so
 *   mesh positioning uses exact chunk origin transforms.
 * - Normals are computed from continuous world-space central differences so
 *   lighting across chunk seams is completely smooth.
 * - Optional perimeter skirts hang downward along all 4 chunk edges so
 *   neighboring chunks at DIFFERENT LOD resolutions never expose sky cracks.
 */
export class TerrainMeshBuilder {
  build(
    heightmap: Heightmap,
    sampling: TerrainSampling,
    skirtDepth: number,
    colorSampler?: TerrainColorSampler
  ): THREE.BufferGeometry {
    const res = heightmap.resolution;
    const side = heightmap.side;
    const size = heightmap.worldSize;
    const step = size / res;

    const surfaceVertCount = side * side;
    // Skirts add one duplicate row of vertices along each of the 4 edges
    const hasSkirt = skirtDepth > 0;
    const skirtVertCount = hasSkirt ? side * 4 : 0;
    const totalVerts = surfaceVertCount + skirtVertCount;

    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const colors = new Float32Array(totalVerts * 3);

    const normalStep = Math.max(0.75, step * 0.5);

    // 1. Surface vertices
    let vPtr = 0;
    for (let iz = 0; iz <= res; iz++) {
      const localZ = iz * step;
      const worldZ = heightmap.originZ + localZ;
      const v = iz / res;

      for (let ix = 0; ix <= res; ix++) {
        const localX = ix * step;
        const worldX = heightmap.originX + localX;
        const u = ix / res;
        const y = heightmap.get(ix, iz);

        positions[vPtr * 3] = localX;
        positions[vPtr * 3 + 1] = y;
        positions[vPtr * 3 + 2] = localZ;

        const n = sampling.getNormal(worldX, worldZ, normalStep);
        normals[vPtr * 3] = n.x;
        normals[vPtr * 3 + 1] = n.y;
        normals[vPtr * 3 + 2] = n.z;

        uvs[vPtr * 2] = u;
        uvs[vPtr * 2 + 1] = v;

        const c = colorSampler
          ? colorSampler(worldX, y, worldZ, 1 - Math.max(-1, Math.min(1, n.y)))
          : { r: 0.45, g: 0.52, b: 0.42 };
        colors[vPtr * 3] = c.r;
        colors[vPtr * 3 + 1] = c.g;
        colors[vPtr * 3 + 2] = c.b;

        vPtr++;
      }
    }

    // 2. Surface triangle indices (CCW winding facing +Y up)
    const surfaceIndexCount = res * res * 6;
    const skirtIndexCount = hasSkirt ? 4 * res * 6 : 0;
    const indices =
      totalVerts > 65535
        ? new Uint32Array(surfaceIndexCount + skirtIndexCount)
        : new Uint16Array(surfaceIndexCount + skirtIndexCount);

    let iPtr = 0;
    for (let iz = 0; iz < res; iz++) {
      for (let ix = 0; ix < res; ix++) {
        const a = iz * side + ix;
        const b = a + 1;
        const c = (iz + 1) * side + ix;
        const d = c + 1;

        indices[iPtr++] = a;
        indices[iPtr++] = c;
        indices[iPtr++] = b;

        indices[iPtr++] = b;
        indices[iPtr++] = c;
        indices[iPtr++] = d;
      }
    }

    // 3. Perimeter skirts (prevents cracks across LOD transitions)
    if (hasSkirt) {
      const appendSkirtEdge = (
        edgeVerts: (t: number) => number,
        flipWinding: boolean
      ): void => {
        const skirtStart = vPtr;
        for (let t = 0; t <= res; t++) {
          const src = edgeVerts(t);
          positions[vPtr * 3] = positions[src * 3];
          positions[vPtr * 3 + 1] = positions[src * 3 + 1] - skirtDepth;
          positions[vPtr * 3 + 2] = positions[src * 3 + 2];

          normals[vPtr * 3] = normals[src * 3];
          normals[vPtr * 3 + 1] = normals[src * 3 + 1];
          normals[vPtr * 3 + 2] = normals[src * 3 + 2];

          uvs[vPtr * 2] = uvs[src * 2];
          uvs[vPtr * 2 + 1] = uvs[src * 2 + 1];

          // Slightly darken skirt base to blend seamlessly into crevices
          colors[vPtr * 3] = colors[src * 3] * 0.8;
          colors[vPtr * 3 + 1] = colors[src * 3 + 1] * 0.8;
          colors[vPtr * 3 + 2] = colors[src * 3 + 2] * 0.8;
          vPtr++;
        }

        for (let t = 0; t < res; t++) {
          const top0 = edgeVerts(t);
          const top1 = edgeVerts(t + 1);
          const bot0 = skirtStart + t;
          const bot1 = skirtStart + t + 1;

          if (!flipWinding) {
            indices[iPtr++] = top0;
            indices[iPtr++] = top1;
            indices[iPtr++] = bot0;

            indices[iPtr++] = top1;
            indices[iPtr++] = bot1;
            indices[iPtr++] = bot0;
          } else {
            indices[iPtr++] = top0;
            indices[iPtr++] = bot0;
            indices[iPtr++] = top1;

            indices[iPtr++] = top1;
            indices[iPtr++] = bot0;
            indices[iPtr++] = bot1;
          }
        }
      };

      // North edge (-Z, iz = 0)
      appendSkirtEdge((t) => t, true);
      // South edge (+Z, iz = res)
      appendSkirtEdge((t) => res * side + t, false);
      // West edge (-X, ix = 0)
      appendSkirtEdge((t) => t * side, false);
      // East edge (+X, ix = res)
      appendSkirtEdge((t) => t * side + res, true);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    return geometry;
  }
}
