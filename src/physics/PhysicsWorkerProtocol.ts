import type {
  PhysicsConfig
} from "./PhysicsConfig";

import type {
  PhysicsBodyDefinition,
  PhysicsBodyId,
  PhysicsBodyProperties,
  PhysicsCollisionEvent,
  PhysicsQuaternion,
  PhysicsSnapshot,
  PhysicsVector3
} from "./PhysicsTypes";

export type PhysicsWorkerRequest =
  | {
      type: "initialize";
      config: PhysicsConfig;
    }
  | {
      type: "createBody";
      definition: PhysicsBodyDefinition;
    }
  | {
      type: "removeBody";
      id: PhysicsBodyId;
    }
  | {
      type: "applyForce";
      id: PhysicsBodyId;
      force: PhysicsVector3;
    }
  | {
      type: "applyImpulse";
      id: PhysicsBodyId;
      impulse: PhysicsVector3;
    }
  | {
      type: "updateBody";
      id: PhysicsBodyId;
      properties: PhysicsBodyProperties;
    }
  | {
      type: "moveKinematic";
      id: PhysicsBodyId;
      position: PhysicsVector3;
      rotation: PhysicsQuaternion;
    }
  | {
      type: "setGravity";
      gravity: PhysicsVector3;
    }
  | {
      type: "step";
      delta: number;
      sequence: number;
    }
  | {
      type: "dispose";
    };

export type PhysicsWorkerResponse =
  | {
      type: "initialized";
    }
  | {
      type: "bodyCreated";
      id: PhysicsBodyId;
    }
  | {
      type: "bodyRemoved";
      id: PhysicsBodyId;
    }
  | {
      type: "stepComplete";
      sequence: number;
      snapshot: PhysicsSnapshot;
      collisions: PhysicsCollisionEvent[];
    }
  | {
      type: "error";
      message: string;
      /** Set when a simulation step failed */
      sequence?: number;
    }
  | {
      type: "disposed";
    };