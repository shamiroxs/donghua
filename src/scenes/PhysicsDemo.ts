import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type BufferGeometry,
  type Scene
} from "three";

import {
  PhysicsLayers,
  PhysicsManager,
  type PhysicsBodyDefinition,
  type PhysicsBodyId,
  type PhysicsVector3
} from "../physics";

export interface PhysicsDemoHandle {
  fixedUpdate(deltaSeconds: number): void;

  dispose(): Promise<void>;
}

export async function createPhysicsDemo(
  scene: Scene,
  physics: PhysicsManager
): Promise<PhysicsDemoHandle> {
  await physics.initialize();

  scene.background = new Color(0x17232e);

  const hemisphere = new HemisphereLight(
    0x9ab9ff,
    0x30251e,
    1.5
  );

  const sun = new DirectionalLight(0xffe1ae, 3);

  sun.position.set(5, 10, 4);

  sun.castShadow = true;

  scene.add(hemisphere, sun);

  const meshes: Mesh[] = [];

  const bodies: PhysicsBodyId[] = [];

  const resettable: {
    id: PhysicsBodyId;
    position: PhysicsVector3;
  }[] = [];

  const createMaterial = (color: number) =>
    new MeshStandardMaterial({
      color,
      roughness: 0.8
    });

  const groundMaterial = createMaterial(0x53665d);
  const blue = createMaterial(0x3b82f6);
  const red = createMaterial(0xef4444);
  const green = createMaterial(0x22c55e);
  const purple = createMaterial(0x8b5cf6);
  const sphereMaterial = createMaterial(0xeab308);

  const materials = [
    groundMaterial,
    blue,
    red,
    green,
    purple,
    sphereMaterial
  ];

  const spawn = (
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    position: PhysicsVector3,
    definition: Omit<
      PhysicsBodyDefinition,
      "id" | "position"
    >
  ): PhysicsBodyId => {
    const mesh = new Mesh(geometry, material);

    mesh.position.set(...position);

    mesh.castShadow =
      definition.motionType !== "static";

    mesh.receiveShadow = true;

    scene.add(mesh);

    meshes.push(mesh);

    const id = physics.createBody(
      { ...definition, position },
      mesh
    );

    bodies.push(id);

    if (definition.motionType === "dynamic") {
      resettable.push({ id, position });
    }

    return id;
  };

  // Static ground
  spawn(
    new BoxGeometry(20, 0.2, 20),
    groundMaterial,
    [0, -0.1, 0],
    {
      motionType: "static",
      shape: {
        type: "box",
        halfExtents: [10, 0.1, 10]
      },
      material: {
        friction: 0.8,
        restitution: 0.1
      }
    }
  );

  // Dynamic boxes
  const boxMaterials = [blue, red, green];

  for (let index = 0; index < 6; index++) {
    spawn(
      new BoxGeometry(0.8, 0.8, 0.8),
      boxMaterials[index % boxMaterials.length],
      [
        (index % 3) * 1.2 - 1.2,
        2 + index * 1.1,
        0
      ],
      {
        motionType: "dynamic",
        shape: {
          type: "box",
          halfExtents: [0.4, 0.4, 0.4]
        },
        mass: 1,
        material: {
          friction: 0.5,
          restitution: 0.15
        }
      }
    );
  }

  const sphereId = spawn(
    new SphereGeometry(0.5, 24, 16),
    sphereMaterial,
    [-3, 5, 0],
    {
      motionType: "dynamic",
      shape: {
        type: "sphere",
        radius: 0.5
      },
      mass: 1,
      material: {
        restitution: 0.55
      }
    }
  );

  // Cylinder
  spawn(
    new CylinderGeometry(0.45, 0.45, 1, 20),
    red,
    [3, 5, 0],
    {
      motionType: "dynamic",
      shape: {
        type: "cylinder",
        radius: 0.45,
        halfHeight: 0.5
      },
      mass: 1
    }
  );

  // Kinematic pusher
  const pusherId = spawn(
    new BoxGeometry(0.4, 0.8, 2),
    purple,
    [-5, 0.42, 0],
    {
      motionType: "kinematic",
      layer: PhysicsLayers.KINEMATIC,
      shape: {
        type: "box",
        halfExtents: [0.2, 0.4, 1]
      }
    }
  );

  let pusherActive = false;

  let pusherTime = 0;

  let lowGravity = false;

  let flashTime = 0;

  const unsubscribeCollision = physics.onCollision(
    (event) => {
      if (
        event.type === "added" &&
        (
          event.bodyA === sphereId ||
          event.bodyB === sphereId
        )
      ) {
        flashTime = 0.15;

        sphereMaterial.emissive.set(0x664400);
      }
    }
  );

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) {
      return;
    }

    if (event.code === "Space") {
      event.preventDefault();

      physics.applyImpulse(sphereId, [4, 5, 0]);
    }

    if (event.code === "KeyR") {
      for (const { id, position } of resettable) {
        physics.updateBody(id, {
          position,
          rotation: [0, 0, 0, 1],
          linearVelocity: [0, 0, 0],
          angularVelocity: [0, 0, 0],
          active: true
        });
      }
    }

    if (event.code === "KeyG") {
      lowGravity = !lowGravity;

      physics.setGravity(
        lowGravity
          ? [0, -1.62, 0]
          : [0, -9.81, 0]
      );
    }

    if (event.code === "KeyK") {
      pusherActive = !pusherActive;
    }
  };

  window.addEventListener("keydown", onKeyDown);

  return {
    fixedUpdate(deltaSeconds: number): void {
      if (pusherActive) {
        pusherTime += deltaSeconds;

        physics.moveKinematic(
          pusherId,
          [-5 * Math.cos(pusherTime * 0.8), 0.42, 0]
        );
      }

      if (flashTime > 0) {
        flashTime -= deltaSeconds;

        if (flashTime <= 0) {
          sphereMaterial.emissive.set(0x000000);
        }
      }
    },

    async dispose(): Promise<void> {
      window.removeEventListener("keydown", onKeyDown);

      unsubscribeCollision();

      for (const id of bodies) {
        physics.removeBody(id);
      }

      for (const mesh of meshes) {
        scene.remove(mesh);

        mesh.geometry.dispose();
      }

      for (const material of materials) {
        material.dispose();
      }

      scene.remove(hemisphere, sun);

      sun.dispose();
    }
  };
}