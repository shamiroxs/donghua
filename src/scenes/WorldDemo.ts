import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import { PhysicsLayers, type PhysicsBodyId } from '../physics';
import { WorldManager } from '../world';

export interface WorldDemoHandle {
  update(deltaSeconds: number): void;
  dispose(): void;
}

const PRESET_SEEDS = [
  'donghua-azure-peaks-001',
  'mistveil-valley-042',
  'crimson-dunes-077',
  'celestial-ridge-108'
] as const;

/**
 * Initial procedural fantasy landscape demonstration for Sub-Chat 03.
 *
 * Features:
 * - Multi-chunk LOD terrain with rolling hills, ridged peaks, and valleys
 * - Multiple distinguishable biomes blended continuously across elevation/climate
 * - Instanced trees, bushes, grass, rocks, ruins, pillars, and shrines
 * - Sea plane, carved lake basins, and meandering downhill rivers
 * - Minimal Physics v1 demonstration: dynamic jade orb resting on a flat static
 *   collision pad positioned on the terrain (explicitly separate from visual
 *   terrain mesh because JoltPhysics v1 does not support heightfield/mesh shapes).
 *
 * Controls:
 * - Mouse drag / wheel: Orbit & zoom camera
 * - W/A/S/D or Arrow keys: Fly/pan exploration target horizontally
 * - V: Toggle terrain wireframe
 * - N: Cycle world seed
 * - R: Reset camera & physics orb
 */
export function createWorldDemo(engine: Engine): WorldDemoHandle {
  const scene = engine.sceneManager.scene;
  const camera = engine.cameraManager.camera;
  const controls = engine.cameraManager.controls;
  const physics = engine.physicsManager;

  // Semi-realistic Donghua misty daylight atmosphere
  scene.background = new THREE.Color(0x9fc2d9);
  scene.fog = new THREE.FogExp2(0x9fc2d9, 0.0038);

  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x564b3b, 1.35);
  const sun = new THREE.DirectionalLight(0xffe7bf, 2.8);
  sun.position.set(110, 145, 70);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 360;
  sun.shadow.camera.left = -120;
  sun.shadow.camera.right = 120;
  sun.shadow.camera.top = 120;
  sun.shadow.camera.bottom = -120;
  scene.add(hemi, sun);

  // Initialize procedural world
  let seedIndex = 0;
  const world = new WorldManager({
    config: {
      seed: PRESET_SEEDS[seedIndex],
      chunkSize: 64,
      seaLevel: 1.5,
      streaming: {
        viewRadius: 3,
        unloadRadius: 4,
        maxChunksPerUpdate: 3,
        updateDistanceThreshold: 8
      },
      physics: {
        mode: 'none'
      }
    },
    assetManager: engine.assetManager,
    physicsManager: physics
  });

  world.initialize(scene, 0, 0);

  // Expand OrbitControls for large landscape exploration
  controls.maxDistance = 320;
  controls.minDistance = 4;
  controls.maxPolarAngle = Math.PI * 0.49;

  const resetCamera = (): void => {
    const targetY = Math.max(world.config.seaLevel + 2, world.sampleHeight(0, 0));
    controls.target.set(0, targetY + 4, 0);
    camera.position.set(58, targetY + 44, 78);
    controls.update();
  };
  resetCamera();

  // Simplified Physics v1 demonstration pad + dynamic jade sphere
  // (Kept decoupled from terrain mesh because Physics v1 supports primitives only)
  const padGeo = new THREE.CylinderGeometry(3.2, 3.6, 0.8, 16);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x9aa09a, roughness: 0.85 });
  const orbGeo = new THREE.SphereGeometry(0.85, 20, 14);
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0x4fd1b5,
    emissive: 0x164e44,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.15
  });

  const padY = Math.max(world.config.seaLevel + 2.5, world.sampleHeight(0, 0));
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.position.set(0, padY - 0.4, 0);
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  scene.add(padMesh);

  const orbMesh = new THREE.Mesh(orbGeo, orbMat);
  orbMesh.position.set(0, padY + 4.5, 0);
  orbMesh.castShadow = true;
  scene.add(orbMesh);

  let padBodyId: PhysicsBodyId | undefined;
  let orbBodyId: PhysicsBodyId | undefined;
  try {
    padBodyId = physics.createBody(
      {
        motionType: 'static',
        layer: PhysicsLayers.STATIC,
        shape: { type: 'cylinder', halfHeight: 0.4, radius: 3.4 },
        position: [0, padY - 0.4, 0],
        material: { friction: 0.8, restitution: 0.2 }
      },
      padMesh
    );

    orbBodyId = physics.createBody(
      {
        motionType: 'dynamic',
        layer: PhysicsLayers.DYNAMIC,
        shape: { type: 'sphere', radius: 0.85 },
        position: [0, padY + 4.5, 0],
        mass: 2,
        material: { friction: 0.4, restitution: 0.45 }
      },
      orbMesh
    );
  } catch {
    // Allow running visual world even if physics worker is not yet ready
  }

  // Lightweight overlay showing world seed, chunk/instance stats, and controls
  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;bottom:10px;left:10px;background:#10151bd9;color:#e6f0f5;' +
    'padding:10px 12px;font:12px monospace;white-space:pre;pointer-events:none;border-radius:4px;';
  document.body.append(hud);

  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent): void => {
    keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'KeyV') {
      world.setWireframe(!world.config.wireframe);
    }

    if (e.code === 'KeyN') {
      seedIndex = (seedIndex + 1) % PRESET_SEEDS.length;
      world.regenerate({ seed: PRESET_SEEDS[seedIndex] }, camera.position.x, camera.position.z);
      const nextY = Math.max(world.config.seaLevel + 2.5, world.sampleHeight(0, 0));
      padMesh.position.set(0, nextY - 0.4, 0);
      if (padBodyId !== undefined) {
        physics.updateBody(padBodyId, { position: [0, nextY - 0.4, 0] });
      }
      if (orbBodyId !== undefined) {
        physics.updateBody(orbBodyId, {
          position: [0, nextY + 4.5, 0],
          linearVelocity: [0, 0, 0],
          angularVelocity: [0, 0, 0],
          active: true
        });
      }
      resetCamera();
    }

    if (e.code === 'KeyR') {
      resetCamera();
      if (orbBodyId !== undefined) {
        const y = padMesh.position.y + 4.9;
        physics.updateBody(orbBodyId, {
          position: [0, y, 0],
          linearVelocity: [0, 0, 0],
          angularVelocity: [0, 0, 0],
          active: true
        });
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    keys.delete(e.code);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  let hudTimer = 0;

  return {
    update(deltaSeconds: number): void {
      // Smooth horizontal WASD/Arrow exploration panning
      const moveSpeed = 52 * deltaSeconds;
      if (keys.size > 0) {
        camera.getWorldDirection(forward);
        forward.y = 0;
        if (forward.lengthSq() > 1e-6) {
          forward.normalize();
        }
        right.crossVectors(forward, camera.up).normalize();

        let mx = 0;
        let mz = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) {
          mx += forward.x * moveSpeed;
          mz += forward.z * moveSpeed;
        }
        if (keys.has('KeyS') || keys.has('ArrowDown')) {
          mx -= forward.x * moveSpeed;
          mz -= forward.z * moveSpeed;
        }
        if (keys.has('KeyD') || keys.has('ArrowRight')) {
          mx += right.x * moveSpeed;
          mz += right.z * moveSpeed;
        }
        if (keys.has('KeyA') || keys.has('ArrowLeft')) {
          mx -= right.x * moveSpeed;
          mz -= right.z * moveSpeed;
        }
        if (mx !== 0 || mz !== 0) {
          camera.position.x += mx;
          camera.position.z += mz;
          controls.target.x += mx;
          controls.target.z += mz;
        }
      }

      world.update(deltaSeconds, camera.position);

      hudTimer += deltaSeconds;
      if (hudTimer >= 0.25) {
        hudTimer = 0;
        const d = world.getDiagnostics();
        hud.textContent =
          `World Seed: ${d.seed}\n` +
          `Chunks: ${d.loadedChunks} loaded | ${d.queuedChunks} queued | Center (${d.cameraChunk.cx}, ${d.cameraChunk.cz})\n` +
          `Instances: ${d.activeInstances} | Water features: ${d.waterFeatures}\n` +
          `WASD/Arrows: Pan | Drag/Wheel: Orbit | V: Wireframe | N: Seed | R: Reset`;
      }
    },

    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      hud.remove();

      if (orbBodyId !== undefined) {
        try {
          physics.removeBody(orbBodyId);
        } catch {
          // PhysicsManager may already be disposed
        }
      }
      if (padBodyId !== undefined) {
        try {
          physics.removeBody(padBodyId);
        } catch {
          // PhysicsManager may already be disposed
        }
      }

      scene.remove(padMesh, orbMesh, hemi, sun);
      padGeo.dispose();
      padMat.dispose();
      orbGeo.dispose();
      orbMat.dispose();
      sun.dispose();
      world.dispose();
    }
  };
}
