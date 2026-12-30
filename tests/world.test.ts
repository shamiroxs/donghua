import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  SeededRandom,
  WorldSeedStreams,
  createWorldConfig,
  validateWorldConfig,
  worldToChunk,
  chunkToWorldOrigin,
  chunkId,
  parseChunkId,
  WorldGenerator,
  TerrainLOD,
  TerrainMeshBuilder,
  WorldManager
} from '../src/world';

describe('world foundation', () => {
  it('validates config and rejects invalid parameters', () => {
    const cfg = createWorldConfig();
    expect(() => validateWorldConfig(cfg)).not.toThrow();
    expect(() => createWorldConfig({ chunkSize: 0 })).toThrow();
    expect(() => createWorldConfig({ streaming: { viewRadius: 5, unloadRadius: 2, maxChunksPerUpdate: 2, updateDistanceThreshold: 4 } })).toThrow();
  });

  it('produces reproducible PRNG sequences from identical seeds', () => {
    const a = new SeededRandom('jade-sect');
    const b = new SeededRandom('jade-sect');
    const c = new SeededRandom('iron-peak');

    const seqA = Array.from({ length: 16 }, () => a.next());
    const seqB = Array.from({ length: 16 }, () => b.next());
    const seqC = Array.from({ length: 16 }, () => c.next());

    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it('keeps chunk streams independent of generation order', () => {
    const s1 = new WorldSeedStreams('seed-alpha');
    const s2 = new WorldSeedStreams('seed-alpha');

    // Generate chunk (2, -3) first in s1, second in s2
    const aFirst = s1.getChunkStream('vegetation', 2, -3).next();
    s1.getChunkStream('vegetation', -1, 4).next();

    s2.getChunkStream('vegetation', -1, 4).next();
    const bSecond = s2.getChunkStream('vegetation', 2, -3).next();

    expect(aFirst).toBe(bSecond);
    expect(s1.getDomainSeed('terrain')).not.toBe(s1.getDomainSeed('vegetation'));
  });

  it('handles negative world coordinates accurately', () => {
    expect(worldToChunk(-0.1, -64.1, 64)).toEqual({ cx: -1, cz: -2 });
    expect(chunkToWorldOrigin(-1, -2, 64)).toEqual({ x: -64, z: -128 });
    expect(parseChunkId(chunkId(-3, 7))).toEqual({ cx: -3, cz: 7 });
  });
});

describe('terrain, biomes, and chunk lifecycle', () => {
  it('generates identical boundary heights across neighboring chunks', () => {
    const cfg = createWorldConfig({ seed: 'seam-test', chunkSize: 64 });
    const gen = new WorldGenerator(cfg);

    const hmA = gen.terrain.generateHeightmap(0, 0, 16);
    const hmB = gen.terrain.generateHeightmap(1, 0, 16);

    for (let iz = 0; iz <= 16; iz++) {
      expect(hmA.get(16, iz)).toBe(hmB.get(0, iz));
    }
  });

  it('selects LOD levels with hysteresis stability', () => {
    const lod = new TerrainLOD({ resolutions: [32, 16, 8], distances: [100, 200, 400] }, 15);
    expect(lod.selectLod(50)).toBe(0);
    expect(lod.selectLod(108, 0)).toBe(0); // within hysteresis band
    expect(lod.selectLod(120, 0)).toBe(1);
    expect(lod.selectLod(92, 1)).toBe(1);  // within hysteresis band
    expect(lod.selectLod(80, 1)).toBe(0);
  });

  it('builds valid BufferGeometry with skirts and vertex colors', () => {
    const cfg = createWorldConfig({ seed: 'mesh-test' });
    const gen = new WorldGenerator(cfg);
    const hm = gen.terrain.generateHeightmap(0, 0, 8);
    const geo = new TerrainMeshBuilder().build(hm, gen.terrain.sampling, 5);

    expect(geo.getAttribute('position').count).toBe(9 * 9 + 9 * 4);
    expect(geo.getAttribute('normal').count).toBe(9 * 9 + 9 * 4);
    expect(geo.getAttribute('color').count).toBe(9 * 9 + 9 * 4);
    expect(geo.index).not.toBeNull();
    geo.dispose();
  });

  it('initializes, regenerates, and disposes WorldManager cleanly', () => {
    const scene = new THREE.Scene();
    const world = new WorldManager({
      config: {
        seed: 'lifecycle-test',
        streaming: { viewRadius: 1, unloadRadius: 2, maxChunksPerUpdate: 4, updateDistanceThreshold: 8 }
      }
    });

    world.initialize(scene, 0, 0);
    const d1 = world.getDiagnostics();
    expect(d1.loadedChunks).toBe(9);
    expect(d1.waterFeatures).toBeGreaterThan(0);

    world.regenerate({ seed: 'lifecycle-test-2' }, 0, 0);
    const d2 = world.getDiagnostics();
    expect(d2.loadedChunks).toBe(9);
    expect(d2.numericSeed).not.toBe(d1.numericSeed);

    world.dispose();
    expect(scene.children.length).toBe(0);
  });
});
