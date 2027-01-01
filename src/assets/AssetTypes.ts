import type * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

export type AssetType = 'model' | 'texture' | 'hdr';

export interface TextureSettings {
  /** 'color' = sRGB (albedo, emissive). 'data' = linear (normal, roughness, AO). */
  role?: 'color' | 'data';
  wrapS?: THREE.Wrapping;
  wrapT?: THREE.Wrapping;
  magFilter?: THREE.MagnificationTextureFilter;
  minFilter?: THREE.MinificationTextureFilter;
  generateMipmaps?: boolean;
  anisotropy?: number;
  /** Use false for textures applied to glTF meshes. */
  flipY?: boolean;
}

export interface AssetDefinition {
  id: string;
  type: AssetType;
  url: string;
  name?: string;
  description?: string;
  tags?: readonly string[];
  metadata?: Readonly<Record<string, unknown>>;
  /** Stored now; acted on in Stage 5. */
  dependencies?: readonly string[];
  priority?: number;
  texture?: TextureSettings;
}

export type LoadedAsset =
  | { kind: 'model'; gltf: GLTF }
  | { kind: 'texture'; texture: THREE.Texture };

/** Keeps a cached asset alive until release() is called. */
export interface AssetHandle<T> {
  readonly value: T;
  release(): void;
}