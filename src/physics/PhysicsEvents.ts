import type { JoltModule } from "./JoltRuntime";

import type {
  PhysicsBodyId,
  PhysicsCollisionEvent
} from "./PhysicsTypes";

export class PhysicsContactEvents {
  private readonly nativeToPublic =
    new Map<number, PhysicsBodyId>();

  private readonly pendingRemoval =
    new Set<number>();

  private readonly queuedEvents:
    PhysicsCollisionEvent[] = [];

  private readonly listener;

  private simulationStep = 0;

  constructor(
    private readonly Jolt: JoltModule
  ) {
    this.listener =
      new Jolt.ContactListenerJS();

    this.listener.OnContactValidate = () => {
      return Jolt
        .ValidateResult_AcceptAllContactsForThisBodyPair;
    };

    this.listener.OnContactAdded = (
      body1,
      body2
    ) => {
      this.recordBodies(
        body1,
        body2,
        "added"
      );
    };

    this.listener.OnContactPersisted = (
      body1,
      body2
    ) => {
      this.recordBodies(
        body1,
        body2,
        "persisted"
      );
    };

    this.listener.OnContactRemoved = (
      pairPointer
    ) => {
      const pair = Jolt.wrapPointer(
        pairPointer,
        Jolt.SubShapeIDPair
      );

      const bodyA = this.getPublicId(
        pair
          .GetBody1ID()
          .GetIndexAndSequenceNumber()
      );

      const bodyB = this.getPublicId(
        pair
          .GetBody2ID()
          .GetIndexAndSequenceNumber()
      );

      if (
        bodyA !== undefined &&
        bodyB !== undefined
      ) {
        this.queuedEvents.push({
          bodyA,
          bodyB,
          type: "removed",
          simulationStep: this.simulationStep
        });
      }
    };
  }

  getNativeListener() {
    return this.listener;
  }

  registerBody(
    nativeId: number,
    publicId: PhysicsBodyId
  ): void {
    this.nativeToPublic.set(
      nativeId >>> 0,
      publicId
    );

    this.pendingRemoval.delete(
      nativeId >>> 0
    );
  }

  markBodyRemoved(nativeId: number): void {
    this.pendingRemoval.add(
      nativeId >>> 0
    );
  }

  beginStep(sequence: number): void {
    this.simulationStep = sequence;
  }

  finishStep(): PhysicsCollisionEvent[] {
    const events = this.queuedEvents.splice(0);

    for (const nativeId of this.pendingRemoval) {
      this.nativeToPublic.delete(nativeId);
    }

    this.pendingRemoval.clear();

    return events;
  }

  dispose(): void {
    this.nativeToPublic.clear();

    this.pendingRemoval.clear();

    this.queuedEvents.length = 0;

    this.Jolt.destroy(this.listener);
  }

  private recordBodies(
    body1Pointer: number,
    body2Pointer: number,
    type: "added" | "persisted"
  ): void {
    const body1 = this.Jolt.wrapPointer(
      body1Pointer,
      this.Jolt.Body
    );

    const body2 = this.Jolt.wrapPointer(
      body2Pointer,
      this.Jolt.Body
    );

    const bodyA = this.getPublicId(
      body1
        .GetID()
        .GetIndexAndSequenceNumber()
    );

    const bodyB = this.getPublicId(
      body2
        .GetID()
        .GetIndexAndSequenceNumber()
    );

    if (
      bodyA === undefined ||
      bodyB === undefined
    ) {
      return;
    }

    this.queuedEvents.push({
      bodyA,
      bodyB,
      type,
      simulationStep: this.simulationStep
    });
  }

  private getPublicId(
    nativeId: number
  ): PhysicsBodyId | undefined {
    return this.nativeToPublic.get(
      nativeId >>> 0
    );
  }
}