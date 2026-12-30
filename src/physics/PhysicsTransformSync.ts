import {
  Object3D,
  Quaternion,
  Vector3
} from "three";

import type {
  PhysicsBodyId,
  PhysicsSnapshot,
  PhysicsTransform
} from "./PhysicsTypes";

export class PhysicsTransformSync {
  private readonly objects =
    new Map<PhysicsBodyId, Object3D>();

  private previous:
    PhysicsSnapshot | null = null;

  private current:
    PhysicsSnapshot | null = null;

  private previousTransforms =
    new Map<PhysicsBodyId, PhysicsTransform>();

  private readonly positionA =
    new Vector3();

  private readonly positionB =
    new Vector3();

  private readonly rotationA =
    new Quaternion();

  private readonly rotationB =
    new Quaternion();

  private readonly parentPosition =
    new Vector3();

  private readonly parentRotation =
    new Quaternion();

  associate(
    id: PhysicsBodyId,
    object: Object3D
  ): void {
    this.objects.set(id, object);
  }

  remove(id: PhysicsBodyId): void {
    this.objects.delete(id);

    this.previousTransforms.delete(id);
  }

  receiveSnapshot(
    snapshot: PhysicsSnapshot
  ): void {
    if (
      this.current &&
      snapshot.sequence <= this.current.sequence
    ) {
      return;
    }

    this.previous = this.current;

    this.current = snapshot;

    this.previousTransforms = new Map(
      this.previous?.transforms.map(
        (transform) => [
          transform.id,
          transform
        ]
      ) ?? []
    );
  }

  sync(alpha: number): void {
    if (!this.current) {
      return;
    }

    const interpolation =
      Math.max(0, Math.min(1, alpha));

    for (
      const currentTransform
      of this.current.transforms
    ) {
      const object =
        this.objects.get(currentTransform.id);

      if (!object) {
        continue;
      }

      const previousTransform =
        this.previousTransforms.get(
          currentTransform.id
        ) ?? currentTransform;

      this.positionA.fromArray(
        previousTransform.position
      );

      this.positionB.fromArray(
        currentTransform.position
      );

      this.rotationA.fromArray(
        previousTransform.rotation
      );

      this.rotationB.fromArray(
        currentTransform.rotation
      );

      this.positionA.lerp(
        this.positionB,
        interpolation
      );

      this.rotationA.slerp(
        this.rotationB,
        interpolation
      );

      if (object.parent) {
        object.parent.updateWorldMatrix(
          true,
          false
        );

        this.parentPosition.copy(
          this.positionA
        );

        object.parent.worldToLocal(
          this.parentPosition
        );

        object.position.copy(
          this.parentPosition
        );

        object.parent.getWorldQuaternion(
          this.parentRotation
        );

        this.parentRotation.invert();

        object.quaternion
          .copy(this.parentRotation)
          .multiply(this.rotationA);
      } else {
        object.position.copy(
          this.positionA
        );

        object.quaternion.copy(
          this.rotationA
        );
      }
    }
  }

  clear(): void {
    this.objects.clear();

    this.previousTransforms.clear();

    this.previous = null;

    this.current = null;
  }
}