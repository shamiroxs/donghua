import {
  initializeJolt
} from "./JoltRuntime";

import {
  PhysicsWorld
} from "./PhysicsWorld";

import {
  PhysicsBodyFactory
} from "./PhysicsBodyFactory";

import {
  PhysicsContactEvents
} from "./PhysicsEvents";

import {
  createPhysicsSnapshot
} from "./PhysicsSnapshot";

import type {
  PhysicsConfig
} from "./PhysicsConfig";

import type {
  PhysicsWorkerRequest,
  PhysicsWorkerResponse
} from "./PhysicsWorkerProtocol";

export class PhysicsWorkerRuntime {
  private world: PhysicsWorld | null = null;

  private bodies:
    PhysicsBodyFactory | null = null;

  private contacts:
    PhysicsContactEvents | null = null;

  private config:
    PhysicsConfig | null = null;

  private simulationTime = 0;

  private initialized = false;

  private disposed = false;

  private commandQueue:
    Promise<void> = Promise.resolve();

  constructor(
    private readonly send: (
      response: PhysicsWorkerResponse,
      transfer?: Transferable[]
    ) => void
  ) {}

  enqueue(
    message: PhysicsWorkerRequest
  ): void {
    this.commandQueue = this.commandQueue
      .then(() => this.handle(message))
      .catch((error: unknown) => {
        this.send({
          type: "error",

          message:
            error instanceof Error
              ? error.message
              : String(error),

          sequence:
            message.type === "step"
              ? message.sequence
              : undefined
        });
      });
  }

  private async handle(
    message: PhysicsWorkerRequest
  ): Promise<void> {
    if (this.disposed) {
      return;
    }

    if (message.type === "initialize") {
      await this.initialize(message.config);

      return;
    }

    if (message.type === "dispose") {
      this.dispose();

      return;
    }

    if (
      !this.world ||
      !this.bodies ||
      !this.contacts ||
      !this.config
    ) {
      throw new Error(
        "Physics worker is not initialized."
      );
    }

    switch (message.type) {
      case "createBody": {
        const body = this.bodies.create(
          message.definition
        );

        this.contacts.registerBody(
          body
            .getNativeId()
            .GetIndexAndSequenceNumber(),

          body.id
        );

        this.send({
          type: "bodyCreated",
          id: body.id
        });

        break;
      }

      case "removeBody": {
        const body = this.bodies.get(
          message.id
        );

        if (body) {
          const nativeId = body
            .getNativeId()
            .GetIndexAndSequenceNumber();

          this.bodies.remove(message.id);

          this.contacts.markBodyRemoved(
            nativeId
          );
        }

        this.send({
          type: "bodyRemoved",
          id: message.id
        });

        break;
      }

      case "applyForce":
        this.bodies.applyForce(
          message.id,
          message.force
        );

        break;

      case "applyImpulse":
        this.bodies.applyImpulse(
          message.id,
          message.impulse
        );

        break;

      case "updateBody":
        this.bodies.updateProperties(
          message.id,
          message.properties
        );

        break;

      case "step": {
        if (
          !Number.isFinite(message.delta) ||
          message.delta <= 0 ||
          message.delta >
            this.config.fixedDelta * 1.01
        ) {
          throw new Error(
            `Invalid physics delta: ${message.delta}`
          );
        }

        this.contacts.beginStep(
          message.sequence
        );

        this.world.step(
          message.delta,
          this.config.collisionSteps
        );

        this.simulationTime += message.delta;

        const collisions =
          this.contacts.finishStep();

        const snapshot =
          createPhysicsSnapshot(
            this.world,
            this.bodies,
            message.sequence,
            this.simulationTime
          );

        this.send(
          {
            type: "stepComplete",

            sequence: message.sequence,

            snapshot,

            collisions
          },
          [
            snapshot.ids.buffer,
            snapshot.transforms.buffer
          ]
        );

        break;
      }
    }
  }

  private async initialize(
    config: PhysicsConfig
  ): Promise<void> {
    if (this.initialized) {
      return;
    }

    const Jolt = await initializeJolt();

    const world = new PhysicsWorld(
      Jolt,
      config
    );

    let contacts:
      PhysicsContactEvents | null = null;

    try {
      contacts =
        new PhysicsContactEvents(Jolt);

      world
        .getPhysicsSystem()
        .SetContactListener(
          contacts.getNativeListener()
        );

      this.config = config;

      this.world = world;

      this.contacts = contacts;

      this.bodies =
        new PhysicsBodyFactory(world);

      this.initialized = true;
    } catch (error) {
      contacts?.dispose();

      world.dispose();

      throw error;
    }

    this.send({
      type: "initialized"
    });
  }

  private dispose(): void {
    if (this.disposed) {
      return;
    }

    this.disposed = true;

    this.bodies?.dispose();

    if (this.world && this.contacts) {
      this.contacts.dispose();
    }

    this.world?.dispose();

    this.bodies = null;

    this.contacts = null;

    this.world = null;

    this.send({
      type: "disposed"
    });
  }
}