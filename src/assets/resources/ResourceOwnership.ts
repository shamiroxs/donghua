import * as THREE from 'three';

/** Resources owned by the asset cache. Instances and scenes only borrow them. */
const shared = new WeakSet<object>();

export const isShared = (resource: object): boolean => shared.has(resource);

export interface ResourceSet {
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  textures: Set<THREE.Texture>;
  skeletons: Set<THREE.Skeleton>;
}

export function collectResources(roots: readonly THREE.Object3D[]): ResourceSet {
  const set: ResourceSet = {
    geometries: new Set(),
    materials: new Set(),
    textures: new Set(),
    skeletons: new Set()
  };

  for (const root of roots) {
    root.traverse((object) => {
      const mesh = object as THREE.SkinnedMesh;
      if (mesh.geometry) set.geometries.add(mesh.geometry);
      if (mesh.skeleton) set.skeletons.add(mesh.skeleton);
      if (!mesh.material) return;

      for (const material of [mesh.material].flat()) {
        set.materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) set.textures.add(value);
        }
      }
    });
  }
  return set;
}

export function markShared(set: ResourceSet): void {
  set.geometries.forEach((r) => shared.add(r));
  set.materials.forEach((r) => shared.add(r));
  set.textures.forEach((r) => shared.add(r));
}

export function disposeTexture(texture: THREE.Texture): void {
  texture.dispose();
  const image: unknown = texture.image;
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) {
    image.close();
  }
}

/** Only the asset system should call this on shared resources. */
export function disposeResources(set: ResourceSet): void {
  set.skeletons.forEach((s) => s.dispose());
  set.textures.forEach(disposeTexture);
  set.materials.forEach((m) => m.dispose());
  set.geometries.forEach((g) => g.dispose());
}