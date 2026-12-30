import type { PhysicsWorld } from "./PhysicsWorld";

import type {
  PhysicsBodyDefinition,
  PhysicsBodyId,
  PhysicsBodyProperties,
  PhysicsVector3
} from "./PhysicsTypes";

import { PhysicsBody } from "./PhysicsBody";

import {
  createShapeResult
} from "./PhysicsShapeFactory";

import {
  createPhysicsMaterial
} from "./PhysicsMaterial";

import {
  PhysicsLayers
} from "./PhysicsLayers";

export class PhysicsBodyFactory {
  private readonly bodies =
    new Map<PhysicsBodyId, PhysicsBody>();

  constructor(
    private readonly world: PhysicsWorld
  ) {}

  create(
    definition: PhysicsBodyDefinition
  ): PhysicsBody {
    if (this.bodies.has(definition.id)) {
      throw new Error(
        `Duplicate physics body ID: ${definition.id}`
      );
    }

    const Jolt = this.world.jolt;

    const position = definition.position ?? [0, 0, 0];

    const rotation =
      definition.rotation ?? [0, 0, 0, 1];

    const nativePosition =
      new Jolt.RVec3(...position);

    const nativeRotation =
      new Jolt.Quat(...rotation);

    const shapeResult =
      createShapeResult(
        Jolt,
        definition.shape
      );

    const motionType = {
      static: Jolt.EMotionType_Static,
      dynamic: Jolt.EMotionType_Dynamic,
      kinematic: Jolt.EMotionType_Kinematic
    }[definition.motionType];

    const layer =
      definition.layer ??
      (
        definition.motionType === "static"
          ? PhysicsLayers.STATIC
          : PhysicsLayers.DYNAMIC
      );

    const settings =
      new Jolt.BodyCreationSettings(
        shapeResult.Get(),
        nativePosition,
        nativeRotation,
        motionType,
        layer
      );

    const material = createPhysicsMaterial(
      definition.material
    );

    settings.mFriction = material.friction;

    settings.mRestitution =
      material.restitution;

    settings.mLinearDamping =
      definition.linearDamping ?? 0.05;

    settings.mAngularDamping =
      definition.angularDamping ?? 0.05;

    settings.mAllowSleeping =
      definition.allowSleep ?? true;

    if (
      definition.mass !== undefined &&
      definition.motionType === "dynamic"
    ) {
      settings.mOverrideMassProperties =
        Jolt.EOverrideMassProperties_CalculateInertia;

      settings.mMassPropertiesOverride.mMass =
        definition.mass;
    }

    const bodyInterface =
      this.world.getBodyInterface();

    const nativeBody =
      bodyInterface.CreateBody(settings);

    Jolt.destroy(settings);

    Jolt.destroy(shapeResult);

    Jolt.destroy(nativePosition);

    Jolt.destroy(nativeRotation);

    if (!nativeBody) {
      throw new Error(
        `Unable to create physics body ${definition.id}`
      );
    }

    bodyInterface.AddBody(
      nativeBody.GetID(),

      definition.motionType === "static"
        ? Jolt.EActivation_DontActivate
        : Jolt.EActivation_Activate
    );

    const body = new PhysicsBody(
      definition.id,
      definition,
      nativeBody
    );

    this.bodies.set(definition.id, body);

    return body;
  }

  get(
    id: PhysicsBodyId
  ): PhysicsBody | undefined {
    return this.bodies.get(id);
  }

  getAll(): IterableIterator<PhysicsBody> {
    return this.bodies.values();
  }

  remove(id: PhysicsBodyId): void {
    const body = this.bodies.get(id);

    if (!body) {
      return;
    }

    const bodyInterface =
      this.world.getBodyInterface();

    bodyInterface.RemoveBody(
      body.getNativeId()
    );

    bodyInterface.DestroyBody(
      body.getNativeId()
    );

    this.bodies.delete(id);
  }

  applyForce(
    id: PhysicsBodyId,
    force: PhysicsVector3
  ): void {
    const body = this.requireBody(id);

    const Jolt = this.world.jolt;

    const vector = new Jolt.Vec3(...force);

    this.world
      .getBodyInterface()
      .AddForce(body.getNativeId(), vector, Jolt.EActivation_Activate);

    Jolt.destroy(vector);
  }

  applyImpulse(
    id: PhysicsBodyId,
    impulse: PhysicsVector3
  ): void {
    const body = this.requireBody(id);

    const Jolt = this.world.jolt;

    const vector = new Jolt.Vec3(...impulse);

    this.world
      .getBodyInterface()
      .AddImpulse(body.getNativeId(), vector);

    Jolt.destroy(vector);
  }

  updateProperties(
    id: PhysicsBodyId,
    properties: PhysicsBodyProperties
  ): void {
    const body = this.requireBody(id);

    const Jolt = this.world.jolt;

    const bodyInterface =
      this.world.getBodyInterface();

    const nativeId = body.getNativeId();

    if (
      properties.position ||
      properties.rotation
    ) {
      const currentPosition =
        bodyInterface.GetPosition(nativeId);

      const currentRotation =
        bodyInterface.GetRotation(nativeId);

      const position =
        properties.position ??
        [
          currentPosition.GetX(),
          currentPosition.GetY(),
          currentPosition.GetZ()
        ];

      const rotation =
        properties.rotation ??
        [
          currentRotation.GetX(),
          currentRotation.GetY(),
          currentRotation.GetZ(),
          currentRotation.GetW()
        ];

      const nativePosition =
        new Jolt.RVec3(...position);

      const nativeRotation =
        new Jolt.Quat(...rotation);

      bodyInterface.SetPositionAndRotation(
        nativeId,
        nativePosition,
        nativeRotation,
        Jolt.EActivation_Activate
      );

      Jolt.destroy(nativePosition);

      Jolt.destroy(nativeRotation);
    }

    if (properties.linearVelocity) {
      const velocity =
        new Jolt.Vec3(
          ...properties.linearVelocity
        );

      bodyInterface.SetLinearVelocity(
        nativeId,
        velocity
      );

      Jolt.destroy(velocity);
    }

    if (properties.angularVelocity) {
      const velocity =
        new Jolt.Vec3(
          ...properties.angularVelocity
        );

      bodyInterface.SetAngularVelocity(
        nativeId,
        velocity
      );

      Jolt.destroy(velocity);
    }

    if (properties.friction !== undefined) {
      bodyInterface.SetFriction(
        nativeId,
        properties.friction
      );
    }

    if (
      properties.restitution !== undefined
    ) {
      bodyInterface.SetRestitution(
        nativeId,
        properties.restitution
      );
    }

    if (
      properties.gravityFactor !== undefined
    ) {
      bodyInterface.SetGravityFactor(
        nativeId,
        properties.gravityFactor
      );
    }

    if (properties.active === true) {
      bodyInterface.ActivateBody(nativeId);
    }

    if (properties.active === false) {
      bodyInterface.DeactivateBody(nativeId);
    }
  }

  dispose(): void {
    for (const id of [...this.bodies.keys()]) {
      this.remove(id);
    }
  }

  private requireBody(
    id: PhysicsBodyId
  ): PhysicsBody {
    const body = this.bodies.get(id);

    if (!body) {
      throw new Error(
        `Unknown physics body ID: ${id}`
      );
    }

    return body;
  }
}