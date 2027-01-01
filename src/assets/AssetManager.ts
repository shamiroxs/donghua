import type * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { EventSystem } from '../core/EventSystem';
import { AssetCache, type CacheEntry } from './AssetCache';
import { AssetError } from './AssetErrors';
import type { AssetEvents } from './AssetEvents';
import { AssetRegistry } from './AssetRegistry';
import type { AssetDefinition, AssetHandle, LoadedAsset } from './AssetTypes';
import { AssetLoaderRegistry } from './loaders/AssetLoader';
import { GLTFAssetLoader } from './loaders/GLTFAssetLoader';
import { TextureAssetLoader } from './loaders/TextureAssetLoader';
import { ModelInstance, type InstanceOptions } from './ModelInstance';
import { assertNoCycles } from './AssetDependencyGraph';

export class AssetManager {
  readonly registry = new AssetRegistry();
  readonly loaders = new AssetLoaderRegistry();
  readonly events = new EventSystem<AssetEvents>();

  private readonly cache = new AssetCache();
  private readonly instances = new Set<ModelInstance>();
  private closed = false;

  constructor(private readonly progress?: (url: string, loaded: number, total: number) => void) {
    this.loaders.register(new GLTFAssetLoader());
    this.loaders.register(new TextureAssetLoader());
  }

  /** Borrowed result: it becomes invalid after unload(). */
  async load(ref: string): Promise<GLTF> {
    return this.model(await this.entry(ref).promise, ref);
  }

  /** Borrowed result. Use acquireTexture() if you keep it. */
  async loadTexture(ref: string): Promise<THREE.Texture> {
    return this.texture(await this.entry(ref).promise, ref);
  }

  async acquireTexture(ref: string): Promise<AssetHandle<THREE.Texture>> {
    const { entry, asset } = await this.acquire(ref);
    try {
      const value = this.texture(asset, ref);
      let released = false;
      return {
        value,
        release: () => {
          if (released) return;
          released = true;
          entry.refs--;
        }
      };
    } catch (error) {
      entry.refs--;
      throw error;
    }
  }

  async createInstance(ref: string, options: InstanceOptions = {}): Promise<ModelInstance> {
    const { entry, asset } = await this.acquire(ref);
    try {
      const instance = new ModelInstance(this.model(asset, ref), options, (i) => {
        this.instances.delete(i);
        entry.refs--;
      });
      this.instances.add(instance);
      return instance;
    } catch (error) {
      entry.refs--;
      throw error;
    }
  }

  /** Engine Core v1 API. The asset stays in use until the manager is disposed. */
  async instantiate(ref: string): Promise<THREE.Object3D> {
    return (await this.createInstance(ref)).object;
  }

  isLoaded(ref: string): boolean {
    return !!this.cache.entries.get(this.key(this.registry.resolve(ref)))?.asset;
  }

  referenceCount(ref: string): number {
    return this.cache.entries.get(this.key(this.registry.resolve(ref)))?.refs ?? 0;
  }

  /** Returns false if the asset is not cached or is still in use. */
  unload(ref: string): boolean {
    return this.evict(this.key(this.registry.resolve(ref)));
  }

  unloadUnused(): number {
    let count = 0;
    let removed = true;
    while (removed) {
      removed = false;
      for (const key of [...this.cache.entries.keys()]) {
        if (this.evict(key)) {
          count++;
          removed = true;
        }
      }
    }
    this.events.emit('cacheCleared', { count });
    return count;
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    for (const instance of [...this.instances]) instance.dispose();
    const count = this.cache.entries.size;
    for (const entry of this.cache.entries.values()) {
      if (entry.asset) this.cache.destroy(entry.asset);
    }
    this.loaders.dispose();
    this.cache.entries.clear();
    this.events.emit('cacheCleared', { count });
    this.events.clear();
  }

  private key(d: AssetDefinition): string {
    return JSON.stringify([d.type, d.url, d.texture ?? null]);
  }

    private async loadDependencies(definition: AssetDefinition, entry: CacheEntry): Promise<void> {
    await Promise.all((definition.dependencies ?? []).map(async (ref) => {
      const { entry: dependency } = await this.acquire(ref);
      if (entry.dead) dependency.refs--;
      else entry.deps.push(dependency);
    }));
  }

  private release(entry: CacheEntry): void {
    entry.dead = true;
    for (const dependency of entry.deps) dependency.refs--;
    entry.deps = [];
  }

  private evict(key: string): boolean {
    const entry = this.cache.entries.get(key);
    if (!entry || entry.refs > 0) return false;
    this.cache.entries.delete(key);
    this.release(entry);
    // A pending load is disposed by its own completion handler.
    if (entry.asset) this.cache.destroy(entry.asset);
    this.events.emit('unloaded', { id: entry.id, url: entry.url });
    return true;
  }

  private entry(ref: string): CacheEntry {
    if (this.closed) throw new AssetError('disposed', ref, 'Asset manager disposed');

    const definition = this.registry.resolve(ref);
    const key = this.key(definition);
    const cached = this.cache.entries.get(key);
    if (cached) return cached;

    const loader = this.loaders.get(definition.type);
    if (!loader) {
      throw new AssetError('unsupported', definition.id, `No loader for ${definition.type}`);
    }

    assertNoCycles(ref, this.registry);
    const { id, url } = definition;
    const entry: CacheEntry = { id, url, refs: 0, deps: [], promise: undefined as never };
    this.cache.entries.set(key, entry);
    this.events.emit('loadStarted', { id, url, complete: false });

    entry.promise = this.loadDependencies(definition, entry)
      .then(() => loader.load(definition, (loadedBytes, totalBytes) => {
        this.progress?.(url, loadedBytes, totalBytes ?? 0);
        this.events.emit('loadProgress', { id, url, loadedBytes, totalBytes, complete: false });
      }))
      .then(
        (asset) => {
          if (this.cache.entries.get(key) !== entry) {
            this.cache.destroy(asset);
            throw new AssetError('unloaded', id, `Asset unloaded while loading: ${id}`);
          }
          this.cache.own(asset);
          entry.asset = asset;
          this.events.emit('loadCompleted', { id, url, complete: true });
          return asset;
        },
        (cause: unknown) => {
          if (this.cache.entries.get(key) === entry) this.cache.entries.delete(key);
          this.release(entry);
          const error = new AssetError('load-failed', id, `Failed to load ${url}`, { cause });
          this.events.emit('loadFailed', { id, url, error });
          throw error;
        }
      );

    return entry;
  }

  /** Loads and takes a reference. */
  private async acquire(ref: string): Promise<{ entry: CacheEntry; asset: LoadedAsset }> {
    const entry = this.entry(ref);
    const asset = await entry.promise;
    const key = this.key(this.registry.resolve(ref));
    if (this.cache.entries.get(key) !== entry) {
      throw new AssetError('unloaded', entry.id, `Asset no longer cached: ${ref}`);
    }
    entry.refs++;
    return { entry, asset };
  }

  private model(asset: LoadedAsset, ref: string): GLTF {
    if (asset.kind !== 'model') throw new AssetError('wrong-type', ref, `Not a model: ${ref}`);
    return asset.gltf;
  }

  private texture(asset: LoadedAsset, ref: string): THREE.Texture {
    if (asset.kind !== 'texture') throw new AssetError('wrong-type', ref, `Not a texture: ${ref}`);
    return asset.texture;
  }
}