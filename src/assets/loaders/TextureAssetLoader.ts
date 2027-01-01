import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { AssetDefinition, LoadedAsset, TextureSettings } from '../AssetTypes';
import type { AssetLoader, ProgressCallback } from './AssetLoader';

export class TextureAssetLoader implements AssetLoader {
  readonly types = ['texture', 'hdr'] as const;
  private readonly images = new THREE.TextureLoader();
  private readonly hdr = new HDRLoader();

  async load(definition: AssetDefinition, onProgress: ProgressCallback): Promise<LoadedAsset> {
    const isHdr = definition.type === 'hdr';
    const texture = isHdr
      ? await this.hdr.loadAsync(definition.url, (e) =>
          onProgress(e.loaded, e.lengthComputable ? e.total : undefined)
        )
      : await this.images.loadAsync(definition.url);

    if (isHdr) {
      texture.mapping = THREE.EquirectangularReflectionMapping;
    } else {
      texture.colorSpace =
        definition.texture?.role === 'data' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    }

    const { role: _role, ...settings }: TextureSettings = definition.texture ?? {};
    Object.assign(texture, settings);
    texture.name = definition.id;
    texture.needsUpdate = true;
    return { kind: 'texture', texture };
  }
}