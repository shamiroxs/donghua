import type { WorldVec3 } from '../WorldTypes';

/** Metadata defining a procedural lake basin and its water surface plane. */
export interface LakeDefinition {
  readonly id: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly radius: number;
  readonly waterLevel: number;
  readonly depth: number;
  readonly rimBlend: number;
}

/** Control point along a procedural river ribbon. */
export interface RiverPoint {
  readonly position: WorldVec3;
  readonly width: number;
  readonly depth: number;
}

/** Metadata defining a procedural river path traced across the terrain. */
export interface RiverDefinition {
  readonly id: string;
  readonly points: readonly RiverPoint[];
  readonly maxWidth: number;
}

/** Summary of active water features inside the world. */
export interface WaterFeatureSummary {
  readonly lakes: readonly LakeDefinition[];
  readonly rivers: readonly RiverDefinition[];
}
