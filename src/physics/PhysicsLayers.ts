export const PhysicsLayers = {
  STATIC: 0,
  DYNAMIC: 1
} as const;

export const PHYSICS_LAYER_COUNT = 2;

export const BroadPhaseLayers = {
  STATIC: 0,
  DYNAMIC: 1
} as const;

export const BROAD_PHASE_LAYER_COUNT = 2;

export function canLayersCollide(
  layerA: number,
  layerB: number
): boolean {
  if (
    layerA === PhysicsLayers.STATIC &&
    layerB === PhysicsLayers.STATIC
  ) {
    return false;
  }

  return true;
}