import type { LoadedAsset } from './AssetTypes';
import { collectResources, disposeResources, disposeTexture, markShared } from './resources/ResourceOwnership';

export interface CacheEntry {
  readonly id: string;
  readonly url: string;
  refs: number;
  promise: Promise<LoadedAsset>;
  asset?: LoadedAsset;
  deps: CacheEntry[];
  dead?: boolean;
}

export class AssetCache {
  readonly entries = new Map<string, CacheEntry>();

  /** Marks a freshly loaded asset as cache-owned. */
  own(asset: LoadedAsset): void {
    if (asset.kind === 'model') {
      markShared(collectResources(asset.gltf.scenes));
    } else {
      markShared({
        geometries: new Set(),
        materials: new Set(),
        textures: new Set([asset.texture]),
        skeletons: new Set()
      });
    }
  }

  destroy(asset: LoadedAsset): void {
    if (asset.kind === 'model') disposeResources(collectResources(asset.gltf.scenes));
    else disposeTexture(asset.texture);
  }
}