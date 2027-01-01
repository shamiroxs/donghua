import { AssetError } from './AssetErrors';
import type { AssetDefinition, AssetType } from './AssetTypes';

/** Implement this to feed the registry from an external database later. */
export interface AssetDatabase {
  fetchDefinitions(): Promise<readonly AssetDefinition[]>;
}

export class AssetRegistry {
  private readonly definitions = new Map<string, AssetDefinition>();

  register(definition: AssetDefinition): void {
    const { id, url } = definition;
    if (!id.trim() || !url.trim()) {
      throw new AssetError('invalid', id, 'Asset id and url are required');
    }
    if (this.definitions.has(id)) {
      throw new AssetError('duplicate', id, `Asset already registered: ${id}`);
    }
    this.definitions.set(id, { ...definition });
  }

  async import(database: AssetDatabase): Promise<void> {
    for (const definition of await database.fetchDefinitions()) {
      this.register(definition);
    }
  }

  /** Does not unload. Call AssetManager.unload(id) first. */
  unregister(id: string): boolean {
    return this.definitions.delete(id);
  }

  get(id: string): AssetDefinition | undefined {
    return this.definitions.get(id);
  }

  list(type?: AssetType): AssetDefinition[] {
    const all = [...this.definitions.values()];
    return type ? all.filter((d) => d.type === type) : all;
  }

  /** Accepts a registered id, or a direct URL with a known extension. */
  resolve(ref: string): AssetDefinition {
    const registered = this.definitions.get(ref);
    if (registered) return registered;

    const path = ref.split(/[?#]/)[0].toLowerCase();
    const type: AssetType | undefined = /\.(glb|gltf)$/.test(path)
      ? 'model'
      : /\.(png|jpe?g|webp)$/.test(path)
        ? 'texture'
        : path.endsWith('.hdr')
          ? 'hdr'
          : undefined;

    if (!type) {
      throw new AssetError('unsupported', ref, `Unknown asset id or format: ${ref}`);
    }
    return { id: ref, type, url: ref };
  }
}