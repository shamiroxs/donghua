import * as THREE from 'three';
import type { AssetManager } from '../AssetManager';
import type { AssetHandle } from '../AssetTypes';
import { markShared } from '../resources/ResourceOwnership';

export const materialPresets = {
  skin: { roughness: 0.6 },
  hair: { roughness: 0.45, side: THREE.DoubleSide },
  cloth: { roughness: 0.85, side: THREE.DoubleSide },
  metal: { roughness: 0.3, metalness: 1 },
  stone: { roughness: 0.95 },
  wood: { roughness: 0.75 },
  glass: { roughness: 0.05, transmission: 1, thickness: 0.2 },
  water: { roughness: 0.08, transparent: true, opacity: 0.75 },
  magic: { emissive: 0x44ffcc, emissiveIntensity: 2 }
} satisfies Record<string, THREE.MeshPhysicalMaterialParameters>;

type MapSlot = 'map' | 'normalMap' | 'roughnessMap' | 'metalnessMap' | 'aoMap' | 'emissiveMap';

export interface MaterialSpec {
  preset?: keyof typeof materialPresets;
  /** MeshPhysicalMaterial. Always used for glass. */
  physical?: boolean;
  params?: THREE.MeshPhysicalMaterialParameters;
  /** Texture asset ids. Register normal/roughness/etc. with role 'data'. */
  maps?: Partial<Record<MapSlot, string>>;
}

interface Entry {
  promise: Promise<THREE.MeshStandardMaterial>;
  textures: AssetHandle<THREE.Texture>[];
  refs: number;
}

export class MaterialManager {
  private readonly library = new Map<string, Entry>();

  constructor(private readonly assets: AssetManager) {}

  /** Returns the existing material if the id is already in the library. */
  create(id: string, spec: MaterialSpec = {}): Promise<THREE.MeshStandardMaterial> {
    const existing = this.library.get(id);
    if (existing) return existing.promise;

    const entry: Entry = { textures: [], refs: 0, promise: undefined as never };
    this.library.set(id, entry);
    entry.promise = this.build(id, spec, entry).catch((error) => {
      entry.textures.forEach((t) => t.release());
      this.library.delete(id);
      throw error;
    });
    return entry.promise;
  }

  async acquire(id: string): Promise<AssetHandle<THREE.MeshStandardMaterial>> {
    const entry = this.library.get(id);
    if (!entry) throw new Error(`Unknown material: ${id}`);
    entry.refs++;
    let released = false;
    return {
      value: await entry.promise,
      release: () => {
        if (!released) entry.refs--;
        released = true;
      }
    };
  }

  async remove(id: string): Promise<boolean> {
    const entry = this.library.get(id);
    if (!entry || entry.refs > 0) return false;
    this.library.delete(id);
    (await entry.promise).dispose();
    entry.textures.forEach((t) => t.release());
    return true;
  }

  /** Call before AssetManager.dispose(). */
  async dispose(): Promise<void> {
    this.library.forEach((entry) => (entry.refs = 0));
    await Promise.all([...this.library.keys()].map((id) => this.remove(id)));
  }

  private async build(id: string, spec: MaterialSpec, entry: Entry) {
    const params = { ...(spec.preset && materialPresets[spec.preset]), ...spec.params };
    const material = spec.physical || spec.preset === 'glass'
      ? new THREE.MeshPhysicalMaterial(params)
      : new THREE.MeshStandardMaterial(params);
    material.name = id;

    for (const [slot, ref] of Object.entries(spec.maps ?? {}) as [MapSlot, string][]) {
      const handle = await this.assets.acquireTexture(ref);
      entry.textures.push(handle);
      material[slot] = handle.value;
    }
    markShared({
      geometries: new Set(), materials: new Set([material]),
      textures: new Set(), skeletons: new Set()
    });
    return material;
  }
}