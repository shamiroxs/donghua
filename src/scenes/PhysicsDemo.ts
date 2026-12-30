import {
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Scene
} from "three";

import {
  PhysicsManager
} from "../physics";

import * as THREE from 'three';

export interface PhysicsDemoHandle {
  update(alpha: number): void;

  dispose(): Promise<void>;
}

export async function createPhysicsDemo(
  scene: Scene,
  physics: PhysicsManager
): Promise<PhysicsDemoHandle> {
  const meshes: Mesh[] = [];

  const materials = [
    new MeshStandardMaterial({
      color: 0x3b82f6
    }),

    new MeshStandardMaterial({
      color: 0xeab308
    }),

    new MeshStandardMaterial({
      color: 0xef4444
    }),

    new MeshStandardMaterial({
      color: 0x22c55e
    })
  ];

  await physics.initialize();

    // Scene background
    scene.background = new THREE.Color(0x17232e);

    // Hemisphere lighting
    const hemisphere = new THREE.HemisphereLight(
    0x9ab9ff,
    0x30251e,
    1.5
    );

    scene.add(hemisphere);

    // Directional lighting
    const sun = new THREE.DirectionalLight(
    0xffe1ae,
    3
    );

    sun.position.set(5, 10, 4);
    sun.castShadow = true;

    scene.add(sun);

    const ground = new THREE.Mesh(
        new THREE.BoxGeometry(20, 0.2, 20),
        new THREE.MeshStandardMaterial({
            color: 0x53665d, // Muted green
            roughness: 0.9
        })
        );

        ground.position.set(0, -0.1, 0);
        ground.receiveShadow = true;
        scene.add(ground);

        meshes.push(ground);

  const groundId = physics.createBody({
    motionType: "static",

    shape: {
      type: "box",
      halfExtents: [10, 0.1, 10]
    },

    position: [0, -0.1, 0],

    material: {
      friction: 0.8,
      restitution: 0.1
    }
  });

  const boxes: number[] = [];

  for (let index = 0; index < 6; index++) {
    const mesh = new Mesh(
      new BoxGeometry(0.8, 0.8, 0.8),

      materials[index % materials.length]
    );

    mesh.position.set(
      (index % 3) * 1.2 - 1.2,
      2 + index * 1.1,
      0
    );

    mesh.castShadow = true;

    mesh.receiveShadow = true;

    scene.add(mesh);

    meshes.push(mesh);

    const id = physics.createBody(
      {
        motionType: "dynamic",

        shape: {
          type: "box",
          halfExtents: [0.4, 0.4, 0.4]
        },

        position: [
          mesh.position.x,
          mesh.position.y,
          mesh.position.z
        ],

        mass: 1,

        material: {
          friction: 0.5,
          restitution: 0.15
        }
      },

      mesh
    );

    boxes.push(id);
  }

  const sphere = new Mesh(
    new SphereGeometry(0.5, 24, 16),

    materials[1]
  );

  sphere.position.set(-3, 5, 0);

  sphere.castShadow = true;

  scene.add(sphere);

  meshes.push(sphere);

  const sphereId = physics.createBody(
    {
      motionType: "dynamic",

      shape: {
        type: "sphere",
        radius: 0.5
      },

      position: [-3, 5, 0],

      mass: 1,

      material: {
        restitution: 0.55
      }
    },

    sphere
  );

  const cylinder = new Mesh(
    new CylinderGeometry(
      0.45,
      0.45,
      1,
      20
    ),

    materials[2]
  );

  cylinder.position.set(3, 5, 0);

  cylinder.castShadow = true;

  scene.add(cylinder);

  meshes.push(cylinder);

  const cylinderId = physics.createBody(
    {
      motionType: "dynamic",

      shape: {
        type: "cylinder",
        radius: 0.45,
        halfHeight: 0.5
      },

      position: [3, 5, 0],

      mass: 1
    },

    cylinder
  );

  const onKeyDown = (
    event: KeyboardEvent
  ) => {
    if (event.code === "Space") {
      event.preventDefault();

      physics.applyImpulse(
        sphereId,
        [4, 5, 0]
      );
    }

    if (event.code === "KeyR") {
      physics.updateBody(sphereId, {
        position: [-3, 5, 0],

        rotation: [0, 0, 0, 1],

        linearVelocity: [0, 0, 0],

        angularVelocity: [0, 0, 0],

        active: true
      });
    }
  };

  window.addEventListener(
    "keydown",
    onKeyDown
  );

  return {
    update(alpha: number): void {
      physics.sync(alpha);
    },

    async dispose(): Promise<void> {
      window.removeEventListener(
        "keydown",
        onKeyDown
      );

      physics.removeBody(groundId);

      for (const id of boxes) {
        physics.removeBody(id);
      }

      physics.removeBody(sphereId);

      physics.removeBody(cylinderId);

      for (const mesh of meshes) {
        scene.remove(mesh);

        mesh.geometry.dispose();
      }

      for (const material of materials) {
        material.dispose();
      }
    }
  };
}