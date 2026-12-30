import * as THREE from 'three';
import type { AssetManager } from '../../core/AssetManager';
import type { ChunkVegetationData, VegetationAssetRef, VegetationInstance } from './VegetationTypes';

/**
 * Owns shared placeholder geometries and materials for instanced vegetation,
 * and constructs lightweight per-chunk `InstancedMesh` groups.
 *
 * Asset pipeline foundation:
 * Production glTF models can be registered via `registerAssetRef()` and loaded
 * asynchronously through Engine Core v1's `AssetManager` without changing
 * placement logic.
 */
export class VegetationManager {
  private readonly trunkGeo: THREE.CylinderGeometry;
  private readonly canopyGeo: THREE.ConeGeometry;
  private readonly bushGeo: THREE.DodecahedronGeometry;
  private readonly grassGeo: THREE.ConeGeometry;

  private readonly trunkMat: THREE.MeshStandardMaterial;
  private readonly canopyMat: THREE.MeshStandardMaterial;
  private readonly bushMat: THREE.MeshStandardMaterial;
  private readonly grassMat: THREE.MeshStandardMaterial;

  private readonly assetRefs = new Map<string, VegetationAssetRef>();
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(private readonly assetManager?: AssetManager) {
    // Placeholder geometries (shared across all chunks for low memory usage)
    this.trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.2, 6);
    this.trunkGeo.translate(0, 1.6, 0);

    // Tall stylized pine silhouette matching semi-realistic Donghua aesthetics
    this.canopyGeo = new THREE.ConeGeometry(1.75, 5.2, 7);
    this.canopyGeo.translate(0, 4.7, 0);

    this.bushGeo = new THREE.DodecahedronGeometry(0.68, 0);
    this.bushGeo.scale(1.15, 0.72, 1.15);
    this.bushGeo.translate(0, 0.35, 0);

    this.grassGeo = new THREE.ConeGeometry(0.24, 0.72, 4);
    this.grassGeo.translate(0, 0.34, 0);

    this.trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c4532,
      roughness: 0.95,
      metalness: 0
    });

    this.canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0
    });

    this.bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0
    });

    this.grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0
    });
  }

  /** Registers an optional external glTF asset reference for future swap-in. */
  registerAssetRef(ref: VegetationAssetRef): void {
    this.assetRefs.set(ref.kind, ref);
  }

  /** Exposes connected AssetManager reference for future production asset streaming. */
  getAssetManager(): AssetManager | undefined {
    return this.assetManager;
  }

  /**
   * Builds a chunk-scoped `THREE.Group` containing instanced vegetation meshes.
   * Returns a cleanup function that releases per-chunk `InstancedMesh` buffers
   * without disposing shared geometries or materials.
   */
  buildChunkGroup(
    data: ChunkVegetationData
  ): { group: THREE.Group; dispose: () => void } {
    const group = new THREE.Group();
    group.name = 'chunk_vegetation';
    const createdMeshes: THREE.InstancedMesh[] = [];

    if (data.trees.length > 0) {
      const trunks = this.buildInstanced(
        data.trees,
        this.trunkGeo,
        this.trunkMat,
        false,
        true
      );
      const canopies = this.buildInstanced(
        data.trees,
        this.canopyGeo,
        this.canopyMat,
        true,
        true
      );
      trunks.name = 'veg_tree_trunks';
      canopies.name = 'veg_tree_canopies';
      group.add(trunks, canopies);
      createdMeshes.push(trunks, canopies);
    }

    if (data.bushes.length > 0) {
      const bushes = this.buildInstanced(
        data.bushes,
        this.bushGeo,
        this.bushMat,
        true,
        false
      );
      bushes.name = 'veg_bushes';
      group.add(bushes);
      createdMeshes.push(bushes);
    }

    if (data.grass.length > 0) {
      const grass = this.buildInstanced(
        data.grass,
        this.grassGeo,
        this.grassMat,
        true,
        false
      );
      grass.name = 'veg_grass';
      group.add(grass);
      createdMeshes.push(grass);
    }

    return {
      group,
      dispose: () => {
        for (const mesh of createdMeshes) {
          mesh.dispose();
        }
        group.clear();
      }
    };
  }

  private buildInstanced(
    instances: readonly VegetationInstance[],
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    applyTint: boolean,
    castShadow: boolean
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;

    for (let i = 0; i < instances.length; i++) {
      const inst = instances[i];
      this.dummy.position.set(inst.position.x, inst.position.y, inst.position.z);
      this.dummy.rotation.set(inst.tiltX, inst.rotationY, inst.tiltZ);
      this.dummy.scale.setScalar(inst.scale);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(i, this.dummy.matrix);

      if (applyTint) {
        this.color.setHex(inst.tint);
        // Subtle deterministic brightness variation based on rotation angle
        const variation = 0.9 + (inst.rotationY / (Math.PI * 2)) * 0.18;
        this.color.multiplyScalar(variation);
        mesh.setColorAt(i, this.color);
      }
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();

    return mesh;
  }

  /** Releases all shared vegetation geometries and materials. */
  dispose(): void {
    this.trunkGeo.dispose();
    this.canopyGeo.dispose();
    this.bushGeo.dispose();
    this.grassGeo.dispose();

    this.trunkMat.dispose();
    this.canopyMat.dispose();
    this.bushMat.dispose();
    this.grassMat.dispose();

    this.assetRefs.clear();
  }
}
