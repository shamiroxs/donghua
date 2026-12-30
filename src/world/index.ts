export { WorldManager, type WorldManagerOptions } from './WorldManager';
export { WorldGenerator } from './WorldGenerator';
export { WorldChunk } from './WorldChunk';
export { WorldChunkManager, type ChunkLifecycleDelegate } from './WorldChunkManager';
export { WorldEventBus, type WorldEvents, type WorldChunkEvent, type WorldChunkLodEvent } from './WorldEvents';
export {
  DEFAULT_WORLD_CONFIG,
  createWorldConfig,
  validateWorldConfig,
  type WorldConfig,
  type WorldConfigOverrides
} from './WorldConfig';
export {
  SeededRandom,
  WorldSeedStreams,
  hashSeedString,
  hashCoords,
  hashCoords3D,
  avalanche32
} from './WorldSeed';
export {
  chunkId,
  parseChunkId,
  worldToChunk,
  chunkToWorldOrigin,
  chunkToWorldCenter,
  getChunkBounds,
  worldToChunkLocal,
  chunkLocalToWorld,
  distanceToChunkXZ,
  chebyshevChunkDistance,
  isInsideBounds2
} from './WorldCoordinates';
export type {
  WorldVec2,
  WorldVec3,
  WorldBounds2,
  WorldBounds3,
  ChunkCoord,
  ChunkId,
  ChunkState,
  WorldRandomDomain,
  WorldFeatureKind,
  WorldFeatureReservation,
  TerrainPhysicsMode,
  WorldDiagnostics
} from './WorldTypes';

export { Heightmap } from './terrain/Heightmap';
export { HeightmapGenerator, gradientNoise2D, fbm2D, ridgedNoise2D } from './terrain/HeightmapGenerator';
export { TerrainGenerator } from './terrain/TerrainGenerator';
export { TerrainSampling, type TerrainSample } from './terrain/TerrainSampling';
export { TerrainLOD } from './terrain/TerrainLOD';
export { TerrainMeshBuilder } from './terrain/TerrainMeshBuilder';
export { TerrainMaterial } from './terrain/TerrainMaterial';
export { TerrainChunk } from './terrain/TerrainChunk';
export { createTerrainConfig, type TerrainConfig, type HeightModifier } from './terrain/TerrainConfig';

export { DEFAULT_BIOMES, hexToBiomeColor } from './biomes/BiomeConfig';
export { BiomeDistribution } from './biomes/BiomeDistribution';
export { BiomeGenerator } from './biomes/BiomeGenerator';
export type { BiomeId, BuiltinBiomeId, BiomeDefinition, ClimateSample, BiomeColor } from './biomes/BiomeTypes';

export { VegetationGenerator } from './vegetation/VegetationGenerator';
export { VegetationManager } from './vegetation/VegetationManager';
export type { VegetationKind, VegetationInstance, ChunkVegetationData, VegetationRule } from './vegetation/VegetationTypes';

export { PropPlacementGenerator, type PropKind, type PropPlacementItem, type ChunkPropData } from './props/PropPlacement';
export { EnvironmentPropManager } from './props/EnvironmentPropManager';

export { WaterManager } from './water/WaterManager';
export { LakeGenerator } from './water/LakeGenerator';
export { RiverGenerator } from './water/RiverGenerator';
export type { LakeDefinition, RiverDefinition, RiverPoint, WaterFeatureSummary } from './water/WaterTypes';

export { ProceduralTextureBank, type ProceduralTextureSet } from './materials/ProceduralTextures';
export { MaterialLibrary } from './materials/MaterialLibrary';
export {
  AtmosphereSystem,
  LIGHTING_MOODS,
  type LightingMoodId,
  type LightingMoodPreset
} from './materials/AtmosphereSystem';
export {
  createDonghuaUniforms,
  applyDonghuaEffects,
  createWaterShader,
  type DonghuaShaderUniforms,
  type DonghuaEffectOptions
} from './materials/ShaderEffects';

export { ArchitecturePrimitives } from './architecture/ArchitecturePrimitives';
export { SettlementManager } from './architecture/SettlementManager';
export { BambooGroveManager } from './vegetation/BambooGroveManager';
export { AmbientLifeManager } from './life/AmbientLifeManager';
export { PlayerController } from './player/PlayerController';

