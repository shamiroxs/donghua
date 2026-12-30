import type { JoltModule } from "./JoltRuntime";
import type { PhysicsShape } from "./PhysicsTypes";

export function createShapeResult(
  Jolt: JoltModule,
  shape: PhysicsShape
) {
  let settings;

  switch (shape.type) {
    case "box": {
      const halfExtents = new Jolt.Vec3(
        ...shape.halfExtents
      );

      settings =
        new Jolt.BoxShapeSettings(halfExtents);

      Jolt.destroy(halfExtents);

      break;
    }

    case "sphere":
      settings =
        new Jolt.SphereShapeSettings(
          shape.radius
        );

      break;

    case "capsule":
      settings =
        new Jolt.CapsuleShapeSettings(
          shape.halfHeight,
          shape.radius
        );

      break;

    case "cylinder":
      settings =
        new Jolt.CylinderShapeSettings(
          shape.halfHeight,
          shape.radius
        );

      break;
  }

  const result = settings.Create();

  Jolt.destroy(settings);

  if (result.HasError()) {
    const message = result.GetError();

    Jolt.destroy(result);

    throw new Error(
      `Physics shape creation failed: ${message}`
    );
  }

  return result;
}