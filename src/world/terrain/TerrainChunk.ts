import * as THREE from 'three';
import type { ChunkCoord } from '../WorldTypes';
import type { Heightmap } from './Heightmap';
import type { TerrainMaterial } from './TerrainMaterial';

/**
 * Renderable terrain slice attached to a `WorldChunk`.
 * Geometry is chunk-owned; material is shared across all terrain chunks.
 */
export class TerrainChunk {
  readonly coord: ChunkCoord;
  readonly mesh: THREE.Mesh;
  lod: number;
  heightmap: Heightmap;
  readonly meanHeight: number;

  constructor(
    coord: ChunkCoord,
    lod: number,
    heightmap: Heightmap,
    geometry: THREE.BufferGeometry,
    material: TerrainMaterial,
    chunkSize: number
  ) {
    this.coord = coord;
    this.lod = lod;
    this.heightmap = heightmap;
    this.meanHeight = heightmap.getMeanHeight();

    this.mesh = new THREE.Mesh(geometry, material.material);
    this.mesh.name = `terrain_chunk_${coord.cx}_${coord.cz}`;
    this.mesh.position.set(coord.cx * chunkSize, 0, coord.cz * chunkSize);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
  }

  /** Replaces chunk geometry when transitioning LOD without reallocating the mesh node. */
  replaceGeometry(lod: number, heightmap: Heightmap, geometry: THREE.BufferGeometry): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.heightmap = heightmap;
    this.lod = lod;
  }

  /** Releases chunk-owned GPU geometry (shared material is NOT disposed here). */
  dispose(): void {
    this.mesh.geometry.dispose();
  }
}
