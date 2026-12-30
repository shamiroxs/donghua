import * as THREE from 'three';
import type { HeightmapGenerator } from '../terrain/HeightmapGenerator';
import type { WorldWaterSettings } from '../WorldConfig';
import type { WorldSeedStreams } from '../WorldSeed';
import { LakeGenerator } from './LakeGenerator';
import { RiverGenerator } from './RiverGenerator';
import type { LakeDefinition, RiverDefinition, WaterFeatureSummary } from './WaterTypes';

/**
 * Manages independent water rendering objects (sea plane, lakes, rivers).
 *
 * Kept separate from terrain geometry so future milestones can upgrade
 * `waterMaterial` to a full animated GLSL shader with reflections, foam,
 * and depth-based transparency without touching terrain code.
 */
export class WaterManager {
  readonly group = new THREE.Group();
  readonly lakeGenerator = new LakeGenerator();
  readonly riverGenerator = new RiverGenerator();

  private readonly waterMaterial: THREE.MeshStandardMaterial;
  private readonly meshes: THREE.Mesh[] = [];
  private lakes: LakeDefinition[] = [];
  private rivers: RiverDefinition[] = [];
  private shimmerTime = 0;

  constructor(
    private readonly settings: WorldWaterSettings,
    private readonly searchRadius: number
  ) {
    this.group.name = 'world_water';
    this.waterMaterial = new THREE.MeshStandardMaterial({
      color: 0x2f7c99,
      roughness: 0.18,
      metalness: 0.12,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
  }

  /** Generates lakes & rivers, registers terrain carving modifiers, and builds water meshes. */
  generate(seeds: WorldSeedStreams, heightGen: HeightmapGenerator): WaterFeatureSummary {
    this.clearMeshes();

    const lakeRng = seeds.createStream('water').fork('lakes');
    const riverRng = seeds.createStream('water').fork('rivers');

    this.lakes = this.settings.enableLakes
      ? this.lakeGenerator.generateLakes(
          lakeRng,
          heightGen,
          this.settings.seaLevel,
          this.settings.maxLakes,
          this.searchRadius
        )
      : [];

    this.rivers = this.settings.enableRivers
      ? this.riverGenerator.generateRivers(
          riverRng,
          heightGen,
          this.settings.seaLevel,
          this.settings.maxRivers,
          this.searchRadius
        )
      : [];

    if (this.lakes.length > 0) {
      heightGen.addModifier(this.lakeGenerator.createCarvingModifier(this.lakes));
    }
    if (this.rivers.length > 0) {
      heightGen.addModifier(this.riverGenerator.createCarvingModifier(this.rivers));
    }

    // Build global sea/lowland water plane spanning the active world horizon
    const seaSize = Math.max(400, this.searchRadius * 4.5);
    const seaGeo = new THREE.PlaneGeometry(seaSize, seaSize, 1, 1);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMesh = new THREE.Mesh(seaGeo, this.waterMaterial);
    seaMesh.name = 'water_sea_plane';
    seaMesh.position.y = this.settings.seaLevel;
    seaMesh.receiveShadow = true;
    this.group.add(seaMesh);
    this.meshes.push(seaMesh);

    // Individual lake water surfaces
    for (const lake of this.lakes) {
      const geo = this.lakeGenerator.buildLakeGeometry(lake);
      const mesh = new THREE.Mesh(geo, this.waterMaterial);
      mesh.name = `water_${lake.id}`;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    // Individual river ribbon meshes
    for (const river of this.rivers) {
      const geo = this.riverGenerator.buildRiverGeometry(river);
      const mesh = new THREE.Mesh(geo, this.waterMaterial);
      mesh.name = `water_${river.id}`;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    return {
      lakes: this.lakes,
      rivers: this.rivers
    };
  }

  /** Lightweight surface animation tick (subtle roughness/opacity shimmer). */
  update(deltaSeconds: number): void {
    this.shimmerTime += deltaSeconds;
    this.waterMaterial.opacity = 0.76 + Math.sin(this.shimmerTime * 1.4) * 0.03;
  }

  /** Returns true if a world XZ position lies within a lake or river channel. */
  isWaterAt = (worldX: number, worldZ: number): boolean => {
    if (this.lakeGenerator.isPointInLake(this.lakes, worldX, worldZ)) {
      return true;
    }
    return this.riverGenerator.isPointInRiver(this.rivers, worldX, worldZ);
  };

  /** Total count of placed lakes and rivers. */
  get featureCount(): number {
    return this.lakes.length + this.rivers.length;
  }

  /** Returns current lakes and rivers metadata. */
  getFeatures(): WaterFeatureSummary {
    return {
      lakes: this.lakes,
      rivers: this.rivers
    };
  }

  private clearMeshes(): void {
    for (const mesh of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.length = 0;
  }

  /** Releases all water meshes and shared material resources. */
  dispose(): void {
    this.clearMeshes();
    this.waterMaterial.dispose();
  }
}
