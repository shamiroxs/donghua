import {
  PHYSICS_TRANSFORM_STRIDE
} from "./PhysicsTypes";

import type {
  PhysicsSnapshot
} from "./PhysicsTypes";

import type {
  PhysicsBodyFactory
} from "./PhysicsBodyFactory";

import type {
  PhysicsWorld
} from "./PhysicsWorld";

export function createPhysicsSnapshot(
  world: PhysicsWorld,
  bodies: PhysicsBodyFactory,
  sequence: number,
  simulationTime: number
): PhysicsSnapshot {
  const bodyInterface =
    world.getBodyInterface();

  let count = 0;

  for (const body of bodies.getAll()) {
    if (body.definition.motionType !== "static") {
      count++;
    }
  }

  const ids = new Uint32Array(count);

  const transforms = new Float32Array(
    count * PHYSICS_TRANSFORM_STRIDE
  );

  let index = 0;

  for (const body of bodies.getAll()) {
    if (body.definition.motionType === "static") {
      continue;
    }

    const nativeId = body.getNativeId();

    let offset =
      index * PHYSICS_TRANSFORM_STRIDE;

    ids[index] = body.id;

    const position =
      bodyInterface.GetPosition(nativeId);

    transforms[offset++] = position.GetX();
    transforms[offset++] = position.GetY();
    transforms[offset++] = position.GetZ();

    const rotation =
      bodyInterface.GetRotation(nativeId);

    transforms[offset++] = rotation.GetX();
    transforms[offset++] = rotation.GetY();
    transforms[offset++] = rotation.GetZ();
    transforms[offset] = rotation.GetW();

    index++;
  }

  return {
    sequence,
    simulationTime,
    ids,
    transforms
  };
}