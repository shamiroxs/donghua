import type {
  PhysicsMaterialDefinition
} from "./PhysicsTypes";

export interface PhysicsMaterial {
  friction: number;
  restitution: number;
}

export const DEFAULT_PHYSICS_MATERIAL: PhysicsMaterial = {
  friction: 0.5,
  restitution: 0
};

export function createPhysicsMaterial(
  definition: PhysicsMaterialDefinition = {}
): PhysicsMaterial {
  return {
    friction: Math.max(
      0,
      definition.friction ??
        DEFAULT_PHYSICS_MATERIAL.friction
    ),

    restitution: Math.min(
      1,
      Math.max(
        0,
        definition.restitution ??
          DEFAULT_PHYSICS_MATERIAL.restitution
      )
    )
  };
}