import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { collectResources } from './resources/ResourceOwnership';

export interface InstanceOptions {
  name?: string;
  position?: THREE.Vector3Like;
  /** Radians, XYZ order. */
  rotation?: THREE.Vector3Like;
  scale?: number | THREE.Vector3Like;
}

export class ModelInstance {
  readonly object: THREE.Object3D;
  /** Borrowed clips. Each instance needs its own AnimationMixer. */
  readonly animations: readonly THREE.AnimationClip[];
  private readonly ownedMaterials = new Set<THREE.Material>();
  private disposed = false;

  constructor(
    gltf: GLTF,
    options: InstanceOptions,
    private readonly onDispose: (instance: ModelInstance) => void
  ) {
    this.object = clone(gltf.scene);
    this.animations = gltf.animations;

    const { name, position, rotation, scale } = options;
    if (name) this.object.name = name;
    if (position) this.object.position.copy(position);
    if (rotation) this.object.rotation.set(rotation.x, rotation.y, rotation.z);
    if (typeof scale === 'number') this.object.scale.setScalar(scale);
    else if (scale) this.object.scale.copy(scale);
  }

  /** Gives this instance private materials for tinting etc. Textures stay shared. */
  makeMaterialsUnique(): THREE.Material[] {
    if (!this.disposed && this.ownedMaterials.size === 0) {
      const copies = new Map<THREE.Material, THREE.Material>();
      const copy = (source: THREE.Material): THREE.Material => {
        let result = copies.get(source);
        if (!result) {
          result = source.clone();
          copies.set(source, result);
          this.ownedMaterials.add(result);
        }
        return result;
      };
      this.object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.material) return;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
      });
    }
    return [...this.ownedMaterials];
  }

  /** Frees instance-owned resources only, then releases the asset. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    collectResources([this.object]).skeletons.forEach((s) => s.dispose());
    this.object.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
    this.ownedMaterials.forEach((m) => m.dispose());
    this.ownedMaterials.clear();
    this.onDispose(this);
  }
}