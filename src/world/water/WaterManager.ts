import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { createWaterShader, type DonghuaShaderUniforms } from '../materials/ShaderEffects';
import type { HeightmapGenerator } from '../terrain/HeightmapGenerator';
import type { WorldWaterSettings } from '../WorldConfig';
import type { WorldSeedStreams } from '../WorldSeed';
import { LakeGenerator } from './LakeGenerator';
import { RiverGenerator } from './RiverGenerator';
import type { LakeDefinition, RiverDefinition, WaterFeatureSummary } from './WaterTypes';

/**
 * Manages independent water rendering objects (sea plane, lakes, rivers) with:
 * - Animated multi-octave waves
 * - Fresnel rim reflection
 * - Dual-layer shimmering water caustics
 * - Half-resolution planar reflection on the sea plane via Three.js `Reflector`
 *   (gracefully disabled in headless tests or when toggled off for low-end GPUs)
 */
export class WaterManager {
  readonly group = new THREE.Group();
  readonly lakeGenerator = new LakeGenerator();
  readonly riverGenerator = new RiverGenerator();

  private readonly lakeRiverMaterial: THREE.Material;
  private readonly meshes: THREE.Mesh[] = [];
  private seaReflector?: Reflector;
  private lakes: LakeDefinition[] = [];
  private rivers: RiverDefinition[] = [];

  constructor(
    private readonly settings: WorldWaterSettings,
    private readonly searchRadius: number,
    private readonly sharedUniforms?: DonghuaShaderUniforms,
    private readonly causticsTexture: THREE.Texture | null = null,
    private readonly enablePlanarReflection = true
  ) {
    this.group.name = 'world_water';

    if (sharedUniforms && typeof document !== 'undefined') {
      const def = createWaterShader(sharedUniforms, causticsTexture, false);
      this.lakeRiverMaterial = new THREE.ShaderMaterial({
        uniforms: def.uniforms,
        vertexShader: def.vertexShader,
        fragmentShader: def.fragmentShader,
        transparent: true,
        side: THREE.DoubleSide
      });
    } else {
      this.lakeRiverMaterial = new THREE.MeshStandardMaterial({
        color: 0x2f7c99,
        roughness: 0.18,
        metalness: 0.12,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide
      });
    }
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

    // Build global sea/lowland water plane with optional planar reflection
    const seaSize = Math.max(460, this.searchRadius * 4.5);
    const seaGeo = new THREE.PlaneGeometry(seaSize, seaSize, 1, 1);

    if (
      this.enablePlanarReflection &&
      this.sharedUniforms &&
      typeof document !== 'undefined'
    ) {
      const reflShader = createWaterShader(
        this.sharedUniforms,
        this.causticsTexture,
        true
      );
      const reflector = new Reflector(seaGeo, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 288,
        color: 0x1f6478,
        shader: reflShader
      });
      reflector.rotation.x = -Math.PI / 2;
      reflector.position.y = this.settings.seaLevel;
      reflector.name = 'water_sea_reflector';
      const mat = reflector.material as THREE.ShaderMaterial;
      mat.transparent = true;
      this.seaReflector = reflector;
      this.group.add(reflector);
    } else {
      seaGeo.rotateX(-Math.PI / 2);
      const seaMesh = new THREE.Mesh(seaGeo, this.lakeRiverMaterial);
      seaMesh.name = 'water_sea_plane';
      seaMesh.position.y = this.settings.seaLevel;
      seaMesh.receiveShadow = true;
      this.group.add(seaMesh);
      this.meshes.push(seaMesh);
    }

    // Individual lake water surfaces (caustics + Fresnel shader)
    for (const lake of this.lakes) {
      const geo = this.lakeGenerator.buildLakeGeometry(lake);
      const mesh = new THREE.Mesh(geo, this.lakeRiverMaterial);
      mesh.name = `water_${lake.id}`;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.meshes.push(mesh);
    }

    // Individual river ribbon meshes (caustics + Fresnel shader)
    for (const river of this.rivers) {
      const geo = this.riverGenerator.buildRiverGeometry(river);
      const mesh = new THREE.Mesh(geo, this.lakeRiverMaterial);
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

  /** Lightweight surface animation tick. */
  update(_deltaSeconds: number): void {
    // Shared uTime uniform drives waves, caustics, and fog continuously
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
    if (this.seaReflector) {
      this.group.remove(this.seaReflector);
      this.seaReflector.geometry.dispose();
      this.seaReflector.dispose();
      this.seaReflector = undefined;
    }
    for (const mesh of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.length = 0;
  }

  /** Releases all water meshes, reflector render target, and shared shader material. */
  dispose(): void {
    this.clearMeshes();
    this.lakeRiverMaterial.dispose();
  }
}
