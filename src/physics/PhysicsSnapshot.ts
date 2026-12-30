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

  const transforms: PhysicsSnapshot["transforms"] =
    [];

  for (const body of bodies.getAll()) {
    if (
      body.definition.motionType === "static"
    ) {
      continue;
    }

    const nativeId = body.getNativeId();

    const position =
      bodyInterface.GetPosition(nativeId);

    const rotation =
      bodyInterface.GetRotation(nativeId);

    transforms.push({
      id: body.id,

      position: [
        position.GetX(),
        position.GetY(),
        position.GetZ()
      ],

      rotation: [
        rotation.GetX(),
        rotation.GetY(),
        rotation.GetZ(),
        rotation.GetW()
      ]
    });
  }

  return {
    sequence,
    simulationTime,
    transforms
  };
}