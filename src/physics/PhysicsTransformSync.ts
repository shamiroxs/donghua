import {
  Object3D,
  Quaternion,
  Vector3
} from "three";

import {
  PHYSICS_TRANSFORM_STRIDE
} from "./PhysicsTypes";

import type {
  PhysicsBodyId,
  PhysicsSnapshot
} from "./PhysicsTypes";

/** Upper limit on stored snapshots */
const MAX_SNAPSHOTS = 8;

export class PhysicsTransformSync {
  private readonly objects =
    new Map<PhysicsBodyId, Object3D>();

  /** Oldest first */
  private readonly snapshots: PhysicsSnapshot[] = [];

  /** Simulation time currently being drawn */
  private renderTime: number | null = null;

  private lastNow: number | null = null;

  private readonly positionA =
    new Vector3();

  private readonly positionB =
    new Vector3();

  private readonly rotationA =
    new Quaternion();

  private readonly rotationB =
    new Quaternion();

  private readonly parentRotation =
    new Quaternion();

  constructor(
    private readonly interpolationDelay = 2 / 60
  ) {}

  associate(
    id: PhysicsBodyId,
    object: Object3D
  ): void {
    this.objects.set(id, object);
  }

  remove(id: PhysicsBodyId): void {
    this.objects.delete(id);
  }

  receiveSnapshot(
    snapshot: PhysicsSnapshot
  ): void {
    const newest =
      this.snapshots[this.snapshots.length - 1];

    if (
      newest &&
      snapshot.sequence <= newest.sequence
    ) {
      return;
    }

    this.snapshots.push(snapshot);

    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots.shift();
    }
  }

  /**
   * The alpha argument is kept for compatibility and is not used.
   * Timing comes from snapshot timestamps and the real clock.
   */
  sync(
    _alpha?: number,
    now: number = performance.now()
  ): void {
    if (this.snapshots.length === 0) {
      return;
    }

    const elapsed =
      this.lastNow === null
        ? 0
        : Math.max(
            0,
            Math.min(0.25, (now - this.lastNow) / 1000)
          );

    this.lastNow = now;

    const renderTime =
      this.advanceClock(elapsed);

    // Find the last snapshot at or before renderTime
    let index = this.snapshots.length - 1;

    while (
      index > 0 &&
      this.snapshots[index].simulationTime > renderTime
    ) {
      index--;
    }

    // Older snapshots are no longer needed
    this.snapshots.splice(0, index);

    const from = this.snapshots[0];

    const to = this.snapshots[1] ?? from;

    const span =
      to.simulationTime - from.simulationTime;

    const factor =
      span > 0
        ? Math.max(
            0,
            Math.min(
              1,
              (renderTime - from.simulationTime) / span
            )
          )
        : 0;

    this.apply(from, to, factor);
  }

  clear(): void {
    this.objects.clear();

    this.snapshots.length = 0;

    this.renderTime = null;

    this.lastNow = null;
  }

  private advanceClock(
    elapsed: number
  ): number {
    const oldest =
      this.snapshots[0].simulationTime;

    const newest =
      this.snapshots[this.snapshots.length - 1]
        .simulationTime;

    const target =
      newest - this.interpolationDelay;

    let time = this.renderTime ?? target;

    if (this.renderTime !== null) {
      // Run slightly faster or slower to stay near the target
      const correction = Math.max(
        -0.5,
        Math.min(0.5, (target - time) * 5)
      );

      time += elapsed * (1 + correction);
    }

    // Never extrapolate past the newest snapshot
    this.renderTime = Math.max(
      oldest,
      Math.min(newest, time)
    );

    return this.renderTime;
  }

  private apply(
    from: PhysicsSnapshot,
    to: PhysicsSnapshot,
    factor: number
  ): void {
    for (let index = 0; index < to.ids.length; index++) {
      const id = to.ids[index];

      const object = this.objects.get(id);

      if (!object) {
        continue;
      }

      // Usually the same slot; search only if bodies changed
      const fromIndex =
        from.ids[index] === id
          ? index
          : from.ids.indexOf(id);

      const source =
        fromIndex === -1 ? to : from;

      const sourceIndex =
        fromIndex === -1 ? index : fromIndex;

      this.read(
        source,
        sourceIndex,
        this.positionA,
        this.rotationA
      );

      this.read(
        to,
        index,
        this.positionB,
        this.rotationB
      );

      this.positionA.lerp(
        this.positionB,
        factor
      );

      this.rotationA.slerp(
        this.rotationB,
        factor
      );

      if (object.parent) {
        object.parent.updateWorldMatrix(
          true,
          false
        );

        object.parent.worldToLocal(
          this.positionA
        );

        object.parent.getWorldQuaternion(
          this.parentRotation
        );

        this.parentRotation.invert();

        this.rotationA.premultiply(
          this.parentRotation
        );
      }

      object.position.copy(this.positionA);

      object.quaternion.copy(this.rotationA);
    }
  }

  private read(
    snapshot: PhysicsSnapshot,
    index: number,
    position: Vector3,
    rotation: Quaternion
  ): void {
    const data = snapshot.transforms;

    const offset =
      index * PHYSICS_TRANSFORM_STRIDE;

    position.set(
      data[offset],
      data[offset + 1],
      data[offset + 2]
    );

    rotation.set(
      data[offset + 3],
      data[offset + 4],
      data[offset + 5],
      data[offset + 6]
    );
  }
}