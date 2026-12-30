import type { JoltModule } from "./JoltRuntime";

import type {
  PhysicsBodyDefinition,
  PhysicsBodyId
} from "./PhysicsTypes";

export class PhysicsBody {
  constructor(
    readonly id: PhysicsBodyId,

    readonly definition: PhysicsBodyDefinition,

    readonly nativeBody:
      InstanceType<JoltModule["Body"]>
  ) {}

  getNativeId() {
    return this.nativeBody.GetID();
  }
}