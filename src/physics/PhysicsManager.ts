import type { Object3D } from "three";

import {
  createPhysicsConfig
} from "./PhysicsConfig";

import type {
  PhysicsConfig
} from "./PhysicsConfig";

import type {
  PhysicsBodyDefinition,
  PhysicsBodyId,
  PhysicsBodyProperties,
  PhysicsCollisionEvent,
  PhysicsQuaternion,
  PhysicsVector3
} from "./PhysicsTypes";

import {
  PhysicsWorkerClient
} from "./PhysicsWorkerClient";

import {
  PhysicsTransformSync
} from "./PhysicsTransformSync";

export class PhysicsManager {
  readonly config: PhysicsConfig;

  private readonly worker:
    PhysicsWorkerClient;

  private readonly transforms:
    PhysicsTransformSync;

  private readonly unsubscribeWorker:
    () => void;

  private readonly collisionListeners =
    new Set<
      (event: PhysicsCollisionEvent) => void
    >();

  private nextBodyId = 1;

  private sequence = 0;

  private pendingSteps = 0;

  private stepInFlight = false;

  private droppedSteps = 0;

  private ready = false;

  private disposed = false;

  private initialization:
    Promise<void> | null = null;

  constructor(
    config: Partial<PhysicsConfig> = {}
  ) {
    this.config =
      createPhysicsConfig(config);

    // Draw two physics steps behind the newest snapshot
    this.transforms =
      new PhysicsTransformSync(
        this.config.fixedDelta * 2
      );

    this.worker =
      new PhysicsWorkerClient();

    this.unsubscribeWorker =
      this.worker.subscribe((response) => {
        if (this.disposed) {
          return;
        }

        if (response.type === "stepComplete") {
          this.stepInFlight = false;

          this.transforms.receiveSnapshot(
            response.snapshot
          );

          for (
            const collision
            of response.collisions
          ) {
            for (
              const listener
              of this.collisionListeners
            ) {
              try {
                listener(collision);
              } catch (error) {
                console.error(
                  "[Physics collision listener]",
                  error
                );
              }
            }
          }

          this.pumpSimulation();
        }

        if (response.type === "error") {
          console.error(
            "[Physics worker]",
            response.message
          );

          // A failed step must not stall the simulation
          if (
            this.stepInFlight &&
            response.sequence === this.sequence
          ) {
            this.stepInFlight = false;

            this.pumpSimulation();
          }
        }
      });
  }

  initialize(): Promise<void> {
    if (this.disposed) {
      return Promise.reject(
        new Error(
          "PhysicsManager has been disposed."
        )
      );
    }

    if (this.ready) {
      return Promise.resolve();
    }

    if (this.initialization) {
      return this.initialization;
    }

    this.initialization = this.worker
      .initialize({
        type: "initialize",
        config: this.config
      })
      .then(() => {
        if (this.disposed) {
          return;
        }

        this.ready = true;
      })
      .catch((error: unknown) => {
        this.initialization = null;

        throw error;
      });

    return this.initialization;
  }

  createBody(
    definition: Omit<
      PhysicsBodyDefinition,
      "id"
    >,
    object?: Object3D
  ): PhysicsBodyId {
    this.assertReady();

    const id = this.nextBodyId++;

    if (object) {
      this.transforms.associate(
        id,
        object
      );
    }

    this.worker.post({
      type: "createBody",

      definition: {
        ...definition,
        id
      }
    });

    return id;
  }

  removeBody(id: PhysicsBodyId): void {
    this.assertReady();

    this.transforms.remove(id);

    this.worker.post({
      type: "removeBody",
      id
    });
  }

  associateObject(
    id: PhysicsBodyId,
    object: Object3D
  ): void {
    this.assertReady();

    this.transforms.associate(
      id,
      object
    );
  }

  /** Stops syncing the object. The body stays in the world. */
  disassociateObject(id: PhysicsBodyId): void {
    this.transforms.remove(id);
  }

  applyForce(
    id: PhysicsBodyId,
    force: PhysicsVector3
  ): void {
    this.assertReady();

    this.worker.post({
      type: "applyForce",
      id,
      force
    });
  }

  applyImpulse(
    id: PhysicsBodyId,
    impulse: PhysicsVector3
  ): void {
    this.assertReady();

    this.worker.post({
      type: "applyImpulse",
      id,
      impulse
    });
  }

  updateBody(
    id: PhysicsBodyId,
    properties: PhysicsBodyProperties
  ): void {
    this.assertReady();

    this.worker.post({
      type: "updateBody",
      id,
      properties
    });
  }

  /**
   * Moves a kinematic body to a target during the next step,
   * so it pushes dynamic bodies. Call once per fixed update.
   */
  moveKinematic(
    id: PhysicsBodyId,
    position: PhysicsVector3,
    rotation: PhysicsQuaternion = [0, 0, 0, 1]
  ): void {
    this.assertReady();

    this.worker.post({
      type: "moveKinematic",
      id,
      position,
      rotation
    });
  }

  setGravity(gravity: PhysicsVector3): void {
    this.assertReady();

    this.worker.post({
      type: "setGravity",
      gravity
    });
  }

  onCollision(
    listener: (
      event: PhysicsCollisionEvent
    ) => void
  ): () => void {
    this.collisionListeners.add(listener);

    return () => {
      this.collisionListeners.delete(
        listener
      );
    };
  }

  fixedUpdate(
    deltaSeconds: number
  ): void {
    if (!this.ready || this.disposed) {
      return;
    }

    const tolerance =
      this.config.fixedDelta * 0.0001;

    if (
      Math.abs(
        deltaSeconds -
        this.config.fixedDelta
      ) > tolerance
    ) {
      throw new Error(
        `Physics timestep mismatch. ` +
        `Expected ${this.config.fixedDelta}, ` +
        `received ${deltaSeconds}.`
      );
    }

    if (
      this.pendingSteps >=
      this.config.maxSubSteps
    ) {
      this.droppedSteps++;

      return;
    }

    this.pendingSteps++;

    this.pumpSimulation();
  }

  sync(alpha: number): void {
    if (this.disposed) {
      return;
    }

    this.transforms.sync(alpha);
  }

  getDiagnostics() {
    return {
      ready: this.ready,

      sequence: this.sequence,

      pendingSteps: this.pendingSteps,

      stepInFlight: this.stepInFlight,

      droppedSteps: this.droppedSteps,

      fixedDelta: this.config.fixedDelta
    };
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }

    this.disposed = true;

    this.ready = false;

    this.pendingSteps = 0;

    this.transforms.clear();

    this.collisionListeners.clear();

    try {
      await this.worker.dispose();
    } finally {
      this.unsubscribeWorker();

      this.worker.terminate();
    }
  }

  private pumpSimulation(): void {
    if (
      !this.ready ||
      this.disposed ||
      this.stepInFlight ||
      this.pendingSteps === 0
    ) {
      return;
    }

    this.pendingSteps--;

    this.stepInFlight = true;

    this.worker.post({
      type: "step",

      delta: this.config.fixedDelta,

      sequence: ++this.sequence
    });
  }

  private assertReady(): void {
    if (!this.ready || this.disposed) {
      throw new Error(
        "PhysicsManager is not initialized."
      );
    }
  }
}