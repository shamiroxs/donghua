import type { BiomeGenerator } from '../biomes/BiomeGenerator';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import type { WorldPropSettings } from '../WorldConfig';
import type { WorldSeedStreams } from '../WorldSeed';
import type { WorldVec3 } from '../WorldTypes';

/** Supported environmental prop categories. */
export type PropKind =
  | 'rock'
  | 'boulder'
  | 'pillar'
  | 'ruin'
  | 'shrine'
  | 'building';

/** Asset-backed prop instance descriptor (ready for glTF substitution via AssetManager). */
export interface PropPlacementItem {
  readonly kind: PropKind;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly scale: number;
  readonly tint: number;
  readonly assetRef?: string;
}

/** Grouped deterministic prop placements for one chunk. */
export interface ChunkPropData {
  readonly rocks: PropPlacementItem[];
  readonly landmarks: PropPlacementItem[];
  readonly totalCount: number;
}

/**
 * Pure deterministic prop placement generator for rocks, ancient pillars,
 * ruins, and Donghua-style stone shrines.
 */
export class PropPlacementGenerator {
  private readonly assetRegistry = new Map<PropKind, string>();

  constructor(
    private readonly seeds: WorldSeedStreams,
    private readonly settings: WorldPropSettings,
    private readonly chunkSize: number,
    private readonly seaLevel: number
  ) {}

  /** Maps a prop kind to a future glTF URL for AssetManager loading. */
  registerAssetRef(kind: PropKind, url: string): void {
    this.assetRegistry.set(kind, url);
  }

  generateChunk(
    cx: number,
    cz: number,
    terrain: TerrainGenerator,
    biomes: BiomeGenerator,
    isWaterAt?: (worldX: number, worldZ: number) => boolean
  ): ChunkPropData {
    if (!this.settings.enabled) {
      return { rocks: [], landmarks: [], totalCount: 0 };
    }

    const originX = cx * this.chunkSize;
    const originZ = cz * this.chunkSize;
    const rockRng = this.seeds.getChunkStream('props', cx, cz, 11);
    const landmarkRng = this.seeds.getChunkStream('props', cx, cz, 97);

    const rocks: PropPlacementItem[] = [];
    const attempts = Math.ceil(this.settings.maxRocksPerChunk * 2.2);

    for (let i = 0; i < attempts && rocks.length < this.settings.maxRocksPerChunk; i++) {
      const worldX = originX + rockRng.next() * this.chunkSize;
      const worldZ = originZ + rockRng.next() * this.chunkSize;

      if (isWaterAt?.(worldX, worldZ)) {
        continue;
      }

      const surface = terrain.sampleSurface(worldX, worldZ);
      if (surface.y - this.seaLevel < -0.4) {
        continue;
      }

      const { biome } = biomes.classifyWorld(
        worldX,
        surface.y,
        worldZ,
        surface.slopeFactor,
        this.seaLevel
      );

      if (!rockRng.chance(biome.foliage.rockDensity)) {
        continue;
      }

      const isBoulder = rockRng.chance(0.28);
      const scale = isBoulder ? rockRng.range(1.1, 2.35) : rockRng.range(0.35, 0.95);
      const kind: PropKind = isBoulder ? 'boulder' : 'rock';

      rocks.push({
        kind,
        position: {
          x: worldX,
          y: surface.y - scale * 0.25,
          z: worldZ
        },
        rotationY: rockRng.next() * Math.PI * 2,
        scale,
        tint: biome.id === 'desert' ? 0xb4966e : biome.id === 'snow' ? 0x9aa4ad : 0x767a7e,
        assetRef: this.assetRegistry.get(kind)
      });
    }

    // Occasional ancient ruin/pillar/shrine landmarks on flatter dry ground
    const landmarks: PropPlacementItem[] = [];
    if (landmarkRng.chance(this.settings.landmarkChance)) {
      const worldX = originX + this.chunkSize * landmarkRng.range(0.22, 0.78);
      const worldZ = originZ + this.chunkSize * landmarkRng.range(0.22, 0.78);
      if (!isWaterAt?.(worldX, worldZ)) {
        const surface = terrain.sampleSurface(worldX, worldZ);
        if (
          surface.y - this.seaLevel > 1.8 &&
          surface.y - this.seaLevel < 26 &&
          surface.slopeRadians < 0.22
        ) {
          const kind: PropKind = landmarkRng.chance(0.38)
            ? 'shrine'
            : landmarkRng.chance(0.6)
              ? 'ruin'
              : 'pillar';

          landmarks.push({
            kind,
            position: { x: worldX, y: surface.y - 0.15, z: worldZ },
            rotationY: landmarkRng.next() * Math.PI * 2,
            scale: landmarkRng.range(0.95, 1.3),
            tint: kind === 'shrine' ? 0xc8c3b8 : 0x8e918c,
            assetRef: this.assetRegistry.get(kind)
          });
        }
      }
    }

    return {
      rocks,
      landmarks,
      totalCount: rocks.length + landmarks.length
    };
  }
}
