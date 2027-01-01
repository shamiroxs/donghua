import type { WebGLRenderer } from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { assetConfig } from '../AssetConfig';
import type { AssetDefinition, LoadedAsset } from '../AssetTypes';
import type { AssetLoader, ProgressCallback } from './AssetLoader';

export class GLTFAssetLoader implements AssetLoader {
  readonly types = ['model'] as const;
  readonly gltfLoader = new GLTFLoader();
  private readonly draco = new DRACOLoader().setDecoderPath(assetConfig.dracoDecoderPath);
  private ktx2?: KTX2Loader;

  constructor() {
    this.gltfLoader.setDRACOLoader(this.draco);
  }

  /** Optional. Copy three/examples/jsm/libs/basis/ to public/basis/ first. */
  enableKTX2(renderer: WebGLRenderer): void {
    this.ktx2?.dispose();
    this.ktx2 = new KTX2Loader()
      .setTranscoderPath(assetConfig.ktx2TranscoderPath)
      .detectSupport(renderer);
    this.gltfLoader.setKTX2Loader(this.ktx2);
  }

  async load(definition: AssetDefinition, onProgress: ProgressCallback): Promise<LoadedAsset> {
    const gltf = await this.gltfLoader.loadAsync(definition.url, (e) =>
      onProgress(e.loaded, e.lengthComputable ? e.total : undefined)
    );
    return { kind: 'model', gltf };
  }

  dispose(): void {
    this.draco.dispose();
    this.ktx2?.dispose();
  }
}