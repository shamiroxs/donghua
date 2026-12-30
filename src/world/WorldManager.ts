import * as THREE from 'three';
import type { AssetManager } from '../core/AssetManager';
import { PhysicsLayers, type PhysicsBodyId, type PhysicsManager } from '../physics';
import { SettlementManager } from './architecture/SettlementManager';
import { AmbientLifeManager } from './life/AmbientLifeManager';
import { AtmosphereSystem, type LightingMoodPreset } from './materials/AtmosphereSystem';
import { MaterialLibrary } from './materials/MaterialLibrary';
import { createDonghuaUniforms, type DonghuaShaderUniforms } from './materials/ShaderEffects';
import { EnvironmentPropManager } from './props/EnvironmentPropManager';
import { TerrainChunk } from './terrain/TerrainChunk';
import { TerrainLOD } from './terrain/TerrainLOD';
import { TerrainMaterial } from './terrain/TerrainMaterial';
import { TerrainMeshBuilder } from './terrain/TerrainMeshBuilder';
import { BambooGroveManager } from './vegetation/BambooGroveManager';
import { VegetationManager } from './vegetation/VegetationManager';
import { WaterManager } from './water/WaterManager';
import type { WorldChunk } from './WorldChunk';
import { WorldChunkManager } from './WorldChunkManager';
import { createWorldConfig, type WorldConfig, type WorldConfigOverrides } from './WorldConfig';
import { chunkToWorldCenter } from './WorldCoordinates';
import { WorldEventBus } from './WorldEvents';
import { WorldGenerator } from './WorldGenerator';
import type { WorldDiagnostics } from './WorldTypes';

export interface WorldManagerOptions {
  config?: WorldConfigOverrides;
  assetManager?: AssetManager;
  physicsManager?: PhysicsManager;
  camera?: THREE.PerspectiveCamera;
  enablePlanarReflection?: boolean;
}

/**
 * Top-level runtime coordinator integrating procedural world generation,
 * PBR/normal/AO/emissive materials, height fog, volumetric mist, CSM shadows,
 * planar-reflection caustic water, Donghua districts, bamboo groves, ambient
 * life, and Engine Core v1 + Physics Module v1.
 */
export class WorldManager {
  readonly root = new THREE.Group();
  readonly events = new WorldEventBus();
  readonly sharedUniforms: DonghuaShaderUniforms;
  readonly materials: MaterialLibrary;
  readonly settlements: SettlementManager;
  readonly bambooGroves: BambooGroveManager;
  readonly ambientLife: AmbientLifeManager;

  config: WorldConfig;
  generator: WorldGenerator;
  atmosphere?: AtmosphereSystem;

  private lod: TerrainLOD;
  private readonly terrainMaterial: TerrainMaterial;
  private readonly meshBuilder = new TerrainMeshBuilder();
  private readonly vegetationManager: VegetationManager;
  private readonly propManager: EnvironmentPropManager;
  private waterManager: WaterManager;
  private chunkManager: WorldChunkManager;

  private readonly physicsManager?: PhysicsManager;
  private readonly camera?: THREE.PerspectiveCamera;
  private readonly enablePlanarReflection: boolean;
  private flatGroundBodyId?: PhysicsBodyId;
  private initialized = false;
  private disposed = false;

  constructor(options: WorldManagerOptions = {}) {
    this.config = createWorldConfig(options.config);
    this.physicsManager = options.physicsManager;
    this.camera = options.camera;
    this.enablePlanarReflection = options.enablePlanarReflection ?? true;

    this.root.name = 'donghua_world_root';
    this.sharedUniforms = createDonghuaUniforms();
    this.generator = new WorldGenerator(this.config);
    this.materials = new MaterialLibrary(this.sharedUniforms, this.generator.seeds.rootSeed);
    this.settlements = new SettlementManager(this.materials);
    this.bambooGroves = new BambooGroveManager(this.materials);
    this.ambientLife = new AmbientLifeManager(this.materials);

    this.lod = new TerrainLOD(this.config.lod);
    this.terrainMaterial = new TerrainMaterial(
      this.config.wireframe,
      this.materials.textures.terrainDetail,
      this.sharedUniforms
    );
    this.vegetationManager = new VegetationManager(options.assetManager);
    this.propManager = new EnvironmentPropManager(options.assetManager);

    const searchRadius = this.config.chunkSize * (this.config.streaming.viewRadius + 0.5);
    this.waterManager = new WaterManager(
      this.config.water,
      searchRadius,
      this.sharedUniforms,
      this.materials.textures.caustics,
      this.enablePlanarReflection
    );
    this.chunkManager = this.createChunkManager();

    this.root.add(this.chunkManager.group);
    this.root.add(this.waterManager.group);
    this.root.add(this.settlements.group);
    this.root.add(this.bambooGroves.group);
    this.root.add(this.ambientLife.group);
  }

  /**
   * Initializes atmosphere (CSM + sky + volumetric fog), water features,
   * settlement flattening pads, chunks, bamboo groves, and ambient life.
   */
  initialize(scene: THREE.Scene, focusX = 0, focusZ = 0): void {
    this.assertAlive();
    if (this.initialized) {
      return;
    }

    // Atmosphere & Cascaded Shadow Maps
    this.atmosphere = new AtmosphereSystem(
      scene,
      this.camera,
      this.sharedUniforms,
      this.materials.textures.softParticle
    );
    this.materials.registerWithCSM((m) => this.atmosphere?.setupMaterial(m));
    this.atmosphere.setupMaterial(this.terrainMaterial.material);
    this.materials.setMoodLanternIntensity(this.atmosphere.currentMood.lanternMultiplier);

    // Register terrain flattening for settlements BEFORE water/chunks generate
    const flattenMod = this.settlements.prepareLayout(
      this.generator.terrain,
      this.config.seaLevel
    );
    this.generator.terrain.addHeightModifier(flattenMod);

    const summary = this.waterManager.generate(
      this.generator.seeds,
      this.generator.terrain.heightmaps
    );
    this.events.emit('waterUpdated', {
      lakeCount: summary.lakes.length,
      riverCount: summary.rivers.length
    });

    this.settlements.buildDistricts(this.generator.terrain, this.config.seaLevel);
    this.bambooGroves.generate(
      this.generator.seeds,
      this.generator.terrain,
      this.config.seaLevel,
      (wx, wz) => this.settlements.isInsideSettlement(wx, wz) || this.waterManager.isWaterAt(wx, wz)
    );
    this.ambientLife.populate(
      this.generator.seeds,
      this.generator.terrain,
      this.config.seaLevel
    );

    this.setupFlatPhysicsProxyIfEnabled();
    this.chunkManager.preloadAround(focusX, focusZ);
    scene.add(this.root);

    this.initialized = true;
    this.events.emit('worldInitialized', this.getDiagnostics());
  }

  /** Cycles through Golden Hour -> Blue Hour -> Shanshui -> Night Qi lighting moods. */
  cycleLightingMood(): LightingMoodPreset | undefined {
    if (!this.atmosphere) return undefined;
    const mood = this.atmosphere.cycleMood();
    this.materials.setMoodLanternIntensity(mood.lanternMultiplier);
    return mood;
  }

  /**
   * Rebuilds the entire world with a new seed or config overrides.
   */
  regenerate(overrides: WorldConfigOverrides, focusX = 0, focusZ = 0): void {
    this.assertAlive();

    this.chunkManager.clear();
    this.removeFlatPhysicsProxy();

    this.config = createWorldConfig({
      seed: overrides.seed ?? this.config.seed,
      chunkSize: overrides.chunkSize ?? this.config.chunkSize,
      seaLevel: overrides.seaLevel ?? this.config.seaLevel,
      wireframe: overrides.wireframe ?? this.config.wireframe,
      terrain: { ...this.config.terrain, ...overrides.terrain },
      lod: {
        resolutions: [...(overrides.lod?.resolutions ?? this.config.lod.resolutions)],
        distances: [...(overrides.lod?.distances ?? this.config.lod.distances)]
      },
      streaming: { ...this.config.streaming, ...overrides.streaming },
      water: { ...this.config.water, ...overrides.water },
      vegetation: { ...this.config.vegetation, ...overrides.vegetation },
      props: { ...this.config.props, ...overrides.props },
      physics: { ...this.config.physics, ...overrides.physics }
    });

    this.terrainMaterial.setWireframe(this.config.wireframe);
    this.generator = new WorldGenerator(this.config);
    this.lod = new TerrainLOD(this.config.lod);

    this.root.remove(this.chunkManager.group);
    this.root.remove(this.waterManager.group);
    this.waterManager.dispose();

    const searchRadius = this.config.chunkSize * (this.config.streaming.viewRadius + 0.5);
    this.waterManager = new WaterManager(
      this.config.water,
      searchRadius,
      this.sharedUniforms,
      this.materials.textures.caustics,
      this.enablePlanarReflection
    );
    this.chunkManager = this.createChunkManager();

    this.root.add(this.chunkManager.group);
    this.root.add(this.waterManager.group);

    const flattenMod = this.settlements.prepareLayout(
      this.generator.terrain,
      this.config.seaLevel
    );
    this.generator.terrain.addHeightModifier(flattenMod);

    const summary = this.waterManager.generate(
      this.generator.seeds,
      this.generator.terrain.heightmaps
    );
    this.events.emit('waterUpdated', {
      lakeCount: summary.lakes.length,
      riverCount: summary.rivers.length
    });

    this.settlements.buildDistricts(this.generator.terrain, this.config.seaLevel);
    this.bambooGroves.generate(
      this.generator.seeds,
      this.generator.terrain,
      this.config.seaLevel,
      (wx, wz) => this.settlements.isInsideSettlement(wx, wz) || this.waterManager.isWaterAt(wx, wz)
    );
    this.ambientLife.populate(
      this.generator.seeds,
      this.generator.terrain,
      this.config.seaLevel
    );

    this.setupFlatPhysicsProxyIfEnabled();
    this.chunkManager.preloadAround(focusX, focusZ);

    this.events.emit('worldRegenerated', this.getDiagnostics());
  }

  /** Updates streaming chunks, LOD, water, atmosphere, settlements, bamboo, and ambient life. */
  update(deltaSeconds: number, cameraPosition: THREE.Vector3): void {
    if (!this.initialized || this.disposed) {
      return;
    }
    this.atmosphere?.update(deltaSeconds, cameraPosition);
    this.chunkManager.update(cameraPosition.x, cameraPosition.z);
    this.waterManager.update(deltaSeconds);
    this.settlements.update(deltaSeconds);
    this.bambooGroves.update(deltaSeconds);
    this.ambientLife.update(deltaSeconds);
  }

  /** Samples final terrain height (including water carving & settlement flattening). */
  sampleHeight(worldX: number, worldZ: number): number {
    return this.generator.terrain.sampleHeight(worldX, worldZ);
  }

  /** Samples walkable surface height for Player Mode (terrain + settlement plazas/platforms). */
  sampleWalkableHeight(worldX: number, worldZ: number): number {
    const ty = this.sampleHeight(worldX, worldZ);
    return Math.max(
      this.config.seaLevel,
      this.settlements.sampleWalkableHeight(worldX, worldZ, ty)
    );
  }

  /** Toggles terrain wireframe display for debugging. */
  setWireframe(enabled: boolean): void {
    this.config.wireframe = enabled;
    this.terrainMaterial.setWireframe(enabled);
  }

  /** Returns live diagnostics snapshot for debug panels. */
  getDiagnostics(): WorldDiagnostics {
    const flatBody = this.flatGroundBodyId !== undefined ? 1 : 0;
    return {
      seed: this.config.seed,
      numericSeed: this.generator.seeds.rootSeed,
      loadedChunks: this.chunkManager.loadedCount,
      queuedChunks: this.chunkManager.queuedCount,
      activeInstances: this.chunkManager.totalInstances,
      waterFeatures: this.waterManager.featureCount,
      physicsBodies: this.chunkManager.totalPhysicsBodies + flatBody,
      physicsMode: this.config.physics.mode,
      cameraChunk: this.chunkManager.centerChunk
    };
  }

  getChunkManager(): WorldChunkManager {
    return this.chunkManager;
  }

  getWaterManager(): WaterManager {
    return this.waterManager;
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.chunkManager.clear();
    this.removeFlatPhysicsProxy();
    this.waterManager.dispose();
    this.settlements.dispose();
    this.bambooGroves.dispose();
    this.ambientLife.dispose();
    this.vegetationManager.dispose();
    this.propManager.dispose();
    this.terrainMaterial.dispose();
    this.atmosphere?.dispose();
    this.materials.dispose();

    this.root.parent?.remove(this.root);
    this.root.clear();

    this.events.emit('worldDisposed', undefined);
    this.events.clear();
  }

  private createChunkManager(): WorldChunkManager {
    return new WorldChunkManager(
      this.config.chunkSize,
      this.config.streaming,
      this.lod,
      this.events,
      {
        buildChunk: (chunk, lod) => this.buildChunk(chunk, lod),
        updateChunkLod: (chunk, nextLod) => this.rebuildChunkTerrainLod(chunk, nextLod),
        releasePhysicsBody: (id) => this.safeRemovePhysicsBody(id)
      }
    );
  }

  private isBlockedForFoliage = (worldX: number, worldZ: number): boolean => {
    return (
      this.waterManager.isWaterAt(worldX, worldZ) ||
      this.settlements.isInsideSettlement(worldX, worldZ)
    );
  };

  private buildChunk(chunk: WorldChunk, lod: number): void {
    const res = this.lod.getResolution(lod);
    const heightmap = this.generator.terrain.generateHeightmap(
      chunk.coord.cx,
      chunk.coord.cz,
      res
    );

    const geometry = this.meshBuilder.build(
      heightmap,
      this.generator.terrain.sampling,
      this.config.terrain.skirtDepth,
      (wx, wy, wz, slopeFactor) =>
        this.generator.biomes.sampleBlendedColor(
          wx,
          wy,
          wz,
          slopeFactor,
          this.config.seaLevel
        )
    );

    const terrainChunk = new TerrainChunk(
      chunk.coord,
      lod,
      heightmap,
      geometry,
      this.terrainMaterial,
      this.config.chunkSize
    );
    chunk.setTerrain(terrainChunk);

    const center = chunkToWorldCenter(chunk.coord.cx, chunk.coord.cz, this.config.chunkSize);
    const centerSample = this.generator.terrain.sampleSurface(center.x, center.z);
    chunk.dominantBiome = this.generator.biomes.classifyWorld(
      center.x,
      centerSample.y,
      center.z,
      centerSample.slopeFactor,
      this.config.seaLevel
    ).biome.id;

    // Instanced vegetation (keeps village/city/sect plateaus clear)
    const vegData = this.generator.vegetation.generateChunk(
      chunk.coord.cx,
      chunk.coord.cz,
      this.generator.terrain,
      this.generator.biomes,
      this.isBlockedForFoliage
    );
    if (vegData.totalCount > 0) {
      const veg = this.vegetationManager.buildChunkGroup(vegData);
      chunk.addObject(veg.group, veg.dispose);
      chunk.instanceCount += vegData.totalCount;
    }

    // Environmental props (keeps village/city/sect plateaus clear)
    const propData = this.generator.props.generateChunk(
      chunk.coord.cx,
      chunk.coord.cz,
      this.generator.terrain,
      this.generator.biomes,
      this.isBlockedForFoliage
    );
    if (propData.totalCount > 0) {
      const props = this.propManager.buildChunkGroup(propData);
      chunk.addObject(props.group, props.dispose);
      chunk.instanceCount += propData.totalCount;
    }

    // Optional coarse static box collision proxy (Physics Module v1 fallback)
    if (
      this.config.physics.mode === 'coarse_chunk_boxes' &&
      this.physicsManager &&
      Math.max(Math.abs(chunk.coord.cx), Math.abs(chunk.coord.cz)) <=
        this.config.physics.coarseChunkRadius
    ) {
      try {
        const half = this.config.chunkSize * 0.5;
        const bodyId = this.physicsManager.createBody({
          motionType: 'static',
          layer: PhysicsLayers.STATIC,
          shape: {
            type: 'box',
            halfExtents: [half, 0.5, half]
          },
          position: [center.x, terrainChunk.meanHeight - 0.5, center.z],
          material: {
            friction: this.config.physics.friction,
            restitution: this.config.physics.restitution
          }
        });
        chunk.physicsBodyIds.push(bodyId);
      } catch {
        // Physics manager may be uninitialized in rendering-only or headless setups
      }
    }
  }

  private rebuildChunkTerrainLod(chunk: WorldChunk, nextLod: number): void {
    if (!chunk.terrain) {
      return;
    }
    const res = this.lod.getResolution(nextLod);
    const heightmap = this.generator.terrain.generateHeightmap(
      chunk.coord.cx,
      chunk.coord.cz,
      res
    );
    const geometry = this.meshBuilder.build(
      heightmap,
      this.generator.terrain.sampling,
      this.config.terrain.skirtDepth,
      (wx, wy, wz, slopeFactor) =>
        this.generator.biomes.sampleBlendedColor(
          wx,
          wy,
          wz,
          slopeFactor,
          this.config.seaLevel
        )
    );
    chunk.terrain.replaceGeometry(nextLod, heightmap, geometry);
  }

  private setupFlatPhysicsProxyIfEnabled(): void {
    if (
      this.config.physics.mode !== 'flat_ground_plane' ||
      !this.physicsManager
    ) {
      return;
    }
    try {
      const half = this.config.physics.groundPlaneHalfExtent;
      this.flatGroundBodyId = this.physicsManager.createBody({
        motionType: 'static',
        layer: PhysicsLayers.STATIC,
        shape: {
          type: 'box',
          halfExtents: [half, 0.5, half]
        },
        position: [0, this.config.physics.groundPlaneY - 0.5, 0],
        material: {
          friction: this.config.physics.friction,
          restitution: this.config.physics.restitution
        }
      });
    } catch {
      this.flatGroundBodyId = undefined;
    }
  }

  private removeFlatPhysicsProxy(): void {
    if (this.flatGroundBodyId !== undefined) {
      this.safeRemovePhysicsBody(this.flatGroundBodyId);
      this.flatGroundBodyId = undefined;
    }
  }

  private safeRemovePhysicsBody(id: PhysicsBodyId): void {
    try {
      this.physicsManager?.removeBody(id);
    } catch {
      // Ignore if PhysicsManager was already disposed during teardown
    }
  }

  private assertAlive(): void {
    if (this.disposed) {
      throw new Error('WorldManager has been disposed.');
    }
  }
}
