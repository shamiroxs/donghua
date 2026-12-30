export interface PhysicsConfig {
  gravity: readonly [number, number, number];
  fixedDelta: number;
  maxSubSteps: number;
  maxBodies: number;
  numBodyMutexes: number;
  maxBodyPairs: number;
  maxContactConstraints: number;
  collisionSteps: number;
  allowSleep: boolean;
}

export const DEFAULT_PHYSICS_CONFIG: PhysicsConfig = {
  gravity: [0, -9.81, 0],

  fixedDelta: 1 / 60,

  maxSubSteps: 5,

  maxBodies: 1024,

  numBodyMutexes: 0,

  maxBodyPairs: 2048,

  maxContactConstraints: 1024,

  collisionSteps: 1,

  allowSleep: true
};

export function createPhysicsConfig(
  overrides: Partial<PhysicsConfig> = {}
): PhysicsConfig {
  return {
    ...DEFAULT_PHYSICS_CONFIG,
    ...overrides
  };
}