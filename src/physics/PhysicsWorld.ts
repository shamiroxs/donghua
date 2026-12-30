import type { JoltModule } from "./JoltRuntime";
import type { PhysicsConfig } from "./PhysicsConfig";
import type {
  PhysicsVector3
} from "./PhysicsTypes";

import {
  PhysicsLayers,
  BroadPhaseLayers,
  PHYSICS_LAYER_COUNT,
  BROAD_PHASE_LAYER_COUNT
} from "./PhysicsLayers";

export class PhysicsWorld {
  readonly jolt: JoltModule;

  private readonly interfaceInstance:
    InstanceType<JoltModule["JoltInterface"]>;

  private readonly physicsSystem:
    ReturnType<
      InstanceType<
        JoltModule["JoltInterface"]
      >["GetPhysicsSystem"]
    >;

  private disposed = false;

  constructor(
    jolt: JoltModule,
    config: PhysicsConfig
  ) {
    this.jolt = jolt;

    const objectLayerFilter =
      new jolt.ObjectLayerPairFilterTable(
        PHYSICS_LAYER_COUNT
      );

    objectLayerFilter.EnableCollision(
      PhysicsLayers.STATIC,
      PhysicsLayers.DYNAMIC
    );

    objectLayerFilter.EnableCollision(
      PhysicsLayers.DYNAMIC,
      PhysicsLayers.DYNAMIC
    );

    const broadPhaseInterface =
      new jolt.BroadPhaseLayerInterfaceTable(
        PHYSICS_LAYER_COUNT,
        BROAD_PHASE_LAYER_COUNT
      );

    broadPhaseInterface.MapObjectToBroadPhaseLayer(
      PhysicsLayers.STATIC,
      new jolt.BroadPhaseLayer(
        BroadPhaseLayers.STATIC
      )
    );

    broadPhaseInterface.MapObjectToBroadPhaseLayer(
      PhysicsLayers.DYNAMIC,
      new jolt.BroadPhaseLayer(
        BroadPhaseLayers.DYNAMIC
      )
    );

    const objectVsBroadPhaseFilter =
      new jolt.ObjectVsBroadPhaseLayerFilterTable(
        broadPhaseInterface,
        BROAD_PHASE_LAYER_COUNT,
        objectLayerFilter,
        PHYSICS_LAYER_COUNT
      );

    const settings = new jolt.JoltSettings();

    settings.mMaxBodies = config.maxBodies;
    //settings.mNumBodyMutexes = config.numBodyMutexes;
    settings.mMaxBodyPairs = config.maxBodyPairs;

    settings.mMaxContactConstraints =
      config.maxContactConstraints;

    settings.mObjectLayerPairFilter =
      objectLayerFilter;

    settings.mBroadPhaseLayerInterface =
      broadPhaseInterface;

    settings.mObjectVsBroadPhaseLayerFilter =
      objectVsBroadPhaseFilter;

    this.interfaceInstance =
      new jolt.JoltInterface(settings);

    jolt.destroy(settings);

    this.physicsSystem =
      this.interfaceInstance.GetPhysicsSystem();

    const gravity = new jolt.Vec3(
      config.gravity[0],
      config.gravity[1],
      config.gravity[2]
    );

    this.physicsSystem.SetGravity(gravity);

    jolt.destroy(gravity);
  }
  setGravity(gravity: PhysicsVector3): void {
  this.assertActive();

  const vector = new this.jolt.Vec3(
    gravity[0],
    gravity[1],
    gravity[2]
  );

  try {
    this.physicsSystem.SetGravity(vector);
  } finally {
    this.jolt.destroy(vector);
  }
}

  getBodyInterface() {
    this.assertActive();

    return this.physicsSystem.GetBodyInterface();
  }

  getPhysicsSystem() {
    this.assertActive();

    return this.physicsSystem;
  }

  step(
    deltaSeconds: number,
    collisionSteps = 1
  ): void {
    this.assertActive();

    this.interfaceInstance.Step(
      deltaSeconds,
      collisionSteps
    );
  }

  optimizeBroadPhase(): void {
    this.assertActive();

    this.physicsSystem.OptimizeBroadPhase();
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }

    this.jolt.destroy(this.interfaceInstance);

    this.disposed = true;
  }

  private assertActive(): void {
    if (this.disposed) {
      throw new Error(
        "PhysicsWorld has already been disposed."
      );
    }
  }
}