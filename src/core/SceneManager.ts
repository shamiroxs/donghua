import * as THREE from 'three';
import { collectResources, disposeResources, isShared } from '../assets/resources/ResourceOwnership';

/** Disposes a tree's resources, skipping anything owned by the asset cache. */
export function disposeTree(root: THREE.Object3D): void {
  const set = collectResources([root]);
  for (const group of [set.geometries, set.materials, set.textures]) {
    for (const resource of group) {
      if (isShared(resource)) (group as Set<object>).delete(resource);
    }
  }
  disposeResources(set);
}

export class SceneManager {
  readonly scene = new THREE.Scene();
  private owned = new Set<THREE.Object3D>();

  add(object: THREE.Object3D, owned = false): void {
    if (owned) this.owned.add(object);
    this.scene.add(object);
  }

  remove(object: THREE.Object3D): void {
    this.scene.remove(object);
    if (this.owned.delete(object)) disposeTree(object);
  }

  dispose(): void {
    const combined = new THREE.Group();
    for (const object of this.owned) combined.add(object);
    disposeTree(combined);
    combined.clear();
    this.owned.clear();
    this.scene.clear();
  }
}