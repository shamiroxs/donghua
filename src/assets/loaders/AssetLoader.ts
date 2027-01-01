import type { AssetDefinition, AssetType, LoadedAsset } from '../AssetTypes';

export type ProgressCallback = (loadedBytes: number, totalBytes?: number) => void;

export interface AssetLoader {
  readonly types: readonly AssetType[];
  load(definition: AssetDefinition, onProgress: ProgressCallback): Promise<LoadedAsset>;
}

export class AssetLoaderRegistry {
  private readonly loaders = new Map<AssetType, AssetLoader>();

  register(loader: AssetLoader): void {
    for (const type of loader.types) this.loaders.set(type, loader);
  }

  get(type: AssetType): AssetLoader | undefined {
    return this.loaders.get(type);
  }
}