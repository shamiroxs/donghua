import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AssetDefinition, LoadedAsset } from '../AssetTypes';
import type { AssetLoader, ProgressCallback } from './AssetLoader';

export class GLTFAssetLoader implements AssetLoader {
  readonly types = ['model'] as const;
  /** Exposed so Draco/KTX2 decoders can be attached later. */
  readonly gltfLoader = new GLTFLoader();

  async load(definition: AssetDefinition, onProgress: ProgressCallback): Promise<LoadedAsset> {
    const gltf = await this.gltfLoader.loadAsync(definition.url, (e) =>
      onProgress(e.loaded, e.lengthComputable ? e.total : undefined)
    );
    return { kind: 'model', gltf };
  }
}