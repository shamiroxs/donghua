import { AssetError } from './AssetErrors';
import type { AssetRegistry } from './AssetRegistry';

export function assertNoCycles(ref: string, registry: AssetRegistry, path: string[] = []): void {
  if (path.includes(ref)) {
    throw new AssetError('invalid', ref, `Dependency cycle: ${[...path, ref].join(' > ')}`);
  }
  for (const next of registry.resolve(ref).dependencies ?? []) {
    assertNoCycles(next, registry, [...path, ref]);
  }
}

export function dependentsOf(id: string, registry: AssetRegistry): string[] {
  return registry.list().filter((d) => d.dependencies?.includes(id)).map((d) => d.id);
}