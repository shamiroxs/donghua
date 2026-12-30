import type { BiomeId } from '../biomes/BiomeTypes';
import type { WorldVec3 } from '../WorldTypes';

/** Supported procedural vegetation instance categories. */
export type VegetationKind = 'tree' | 'bush' | 'grass';

/** Optional reference linking a vegetation kind to a future production glTF asset. */
export interface VegetationAssetRef {
  readonly kind: VegetationKind;
  readonly assetUrl?: string;
}

/** Placement rules controlling where a vegetation category can spawn. */
export interface VegetationRule {
  readonly kind: VegetationKind;
  readonly minSpacing: number;
  readonly maxSlopeRadians: number;
  readonly minHeightAboveWater: number;
  readonly maxHeightAboveWater: number;
  readonly minScale: number;
  readonly maxScale: number;
  /** Offset along Y applied after sampling terrain surface (meters). */
  readonly sinkDepth: number;
}

/** Single deterministic instance transform generated for a chunk. */
export interface VegetationInstance {
  readonly kind: VegetationKind;
  readonly position: WorldVec3;
  readonly rotationY: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly scale: number;
  readonly tint: number;
  readonly biomeId: BiomeId;
}

/** Grouped vegetation placements generated for one chunk. */
export interface ChunkVegetationData {
  readonly trees: VegetationInstance[];
  readonly bushes: VegetationInstance[];
  readonly grass: VegetationInstance[];
  readonly totalCount: number;
}
