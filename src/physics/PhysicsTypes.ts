export type PhysicsBodyId = number;

export type PhysicsVector3 = [
  number,
  number,
  number
];

export type PhysicsQuaternion = [
  number,
  number,
  number,
  number
];

export type PhysicsMotionType =
  | "static"
  | "dynamic"
  | "kinematic";

export type PhysicsShape =
  | {
      type: "box";
      halfExtents: PhysicsVector3;
    }
  | {
      type: "sphere";
      radius: number;
    }
  | {
      type: "capsule";
      halfHeight: number;
      radius: number;
    }
  | {
      type: "cylinder";
      halfHeight: number;
      radius: number;
    };

export interface PhysicsMaterialDefinition {
  friction?: number;
  restitution?: number;
}

export interface PhysicsBodyDefinition {
  id: PhysicsBodyId;

  motionType: PhysicsMotionType;

  shape: PhysicsShape;

  position?: PhysicsVector3;

  rotation?: PhysicsQuaternion;

  mass?: number;

  layer?: number;

  material?: PhysicsMaterialDefinition;

  linearDamping?: number;

  angularDamping?: number;

  allowSleep?: boolean;
}

export interface PhysicsTransform {
  id: PhysicsBodyId;

  position: PhysicsVector3;

  rotation: PhysicsQuaternion;
}

/** Floats per body: px, py, pz, qx, qy, qz, qw */
export const PHYSICS_TRANSFORM_STRIDE = 7;

export interface PhysicsSnapshot {
  sequence: number;

  /** Simulation time in seconds */
  simulationTime: number;

  /** One body ID per body */
  ids: Uint32Array<ArrayBuffer>;

  /** PHYSICS_TRANSFORM_STRIDE floats per body, same order as ids */
  transforms: Float32Array<ArrayBuffer>;
}

export interface PhysicsBodyProperties {
  position?: PhysicsVector3;

  rotation?: PhysicsQuaternion;

  linearVelocity?: PhysicsVector3;

  angularVelocity?: PhysicsVector3;

  friction?: number;

  restitution?: number;

  gravityFactor?: number;

  active?: boolean;
}

export interface PhysicsCollisionEvent {
  bodyA: PhysicsBodyId;

  bodyB: PhysicsBodyId;

  type: "added" | "persisted" | "removed";

  simulationStep: number;
}