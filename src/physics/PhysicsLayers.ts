export const PhysicsLayers = {
  STATIC: 0,
  DYNAMIC: 1,
  KINEMATIC: 2,
  CHARACTER: 3,
  PROJECTILE: 4,
  DEBRIS: 5
} as const;

export const PHYSICS_LAYER_COUNT = 6;

export const BroadPhaseLayers = {
  STATIC: 0,
  DYNAMIC: 1
} as const;

export const BROAD_PHASE_LAYER_COUNT = 2;

/** Layer pairs that ignore each other. All other pairs collide. */
const IGNORED_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [PhysicsLayers.STATIC, PhysicsLayers.STATIC],
  [PhysicsLayers.STATIC, PhysicsLayers.KINEMATIC],
  [PhysicsLayers.KINEMATIC, PhysicsLayers.KINEMATIC],
  [PhysicsLayers.PROJECTILE, PhysicsLayers.PROJECTILE],
  [PhysicsLayers.DEBRIS, PhysicsLayers.DEBRIS],
  [PhysicsLayers.DEBRIS, PhysicsLayers.CHARACTER],
  [PhysicsLayers.DEBRIS, PhysicsLayers.PROJECTILE]
];

export function canLayersCollide(
  layerA: number,
  layerB: number
): boolean {
  return !IGNORED_PAIRS.some(
    ([a, b]) =>
      (a === layerA && b === layerB) ||
      (a === layerB && b === layerA)
  );
}