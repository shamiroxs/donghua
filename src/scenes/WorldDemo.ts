import * as THREE from 'three';
import type { Engine } from '../core/Engine';
import { PhysicsLayers, type PhysicsBodyId } from '../physics';
import { PlayerController, WorldManager } from '../world';
import { CollisionWorld } from '../world/collision/CollisionWorld';
import { Inventory } from '../inventory/Inventory';
import { ControlsPanel } from '../inventory/ControlsPanel';

export interface WorldDemoHandle {
  update(deltaSeconds: number): void;
  dispose(): void;
  ready: Promise<void>;
}

const PRESET_SEEDS = [
  'donghua-azure-peaks-001',
  'mistveil-valley-042',
  'crimson-dunes-077',
  'celestial-ridge-108'
] as const;

/**
 * Rich Donghua Xianxia World Demonstration with TWO modes:
 * 1. Free Overview Mode (default): OrbitControls + WASD pan over the entire world
 * 2. Player Mode (press `M`): Top-back chase camera behind the hanfu cultivator
 *    with `WASD` movement, `Shift` sprint, `Space` jump, and mouse-drag orbit!
 *
 * Hotkeys:
 * - M: Toggle Overview Mode <-> Player Mode
 * - L: Cycle lighting mood (Golden Hour / Blue Hour / Shanshui / Night Qi)
 * - V: Toggle terrain wireframe
 * - N: Cycle world seed
 * - R: Reset view / player position
 */
export function createWorldDemo(engine: Engine): WorldDemoHandle {
  const scene = engine.sceneManager.scene;
  const camera = engine.cameraManager.camera;
  const controls = engine.cameraManager.controls;
  const physics = engine.physicsManager;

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
    physicsManager: physics,
    camera,
    enablePlanarReflection: true
  });

  world.initialize(scene, 0, 0);

  // Stylized Donghua cultivator avatar for Player Mode
    const player = new PlayerController();
    const heroLoad = player.load(engine.assetManager).catch((e) => console.error('Hero failed to load', e));

  let resolveWorld!: () => void;
  const worldReady = new Promise<void>((resolve) => (resolveWorld = resolve));
  let lastChunks = 0;
  let stableFrames = 0;

  const spawnGround = world.sampleWalkableHeight(0, 22);
  player.teleport(0, spawnGround, 22);
  scene.add(player.group);

    const collision = new CollisionWorld();
  const head = new THREE.Vector3();
  player.group.userData.noCollide = true;
  world.ambientLife.group.userData.noCollide = true;
  const ground = (x: number, z: number): number =>
    Math.max(world.sampleWalkableHeight(x, z), collision.groundY(x, z, player.position.y));

  //world.atmosphere?.setupMaterial(world.materials.hanfuOuter);

  // Camera overview configuration
  controls.maxDistance = 320;
  controls.minDistance = 4;
  controls.maxPolarAngle = Math.PI * 0.49;

  let playerMode = false;
  const inventory = new Inventory(() => keys.clear(), () => void player.configure());
  const controlsPanel = new ControlsPanel(() => void player.configure());

  const setPlayerMode = (enabled: boolean): void => {
    playerMode = enabled;
    inventory.setVisible(!enabled);
    player.setActive(enabled);
    controls.enabled = !enabled;
    if (!enabled) {
      controls.target.set(player.position.x, player.position.y + 3, player.position.z);
      controls.update();
    }
  };

  const resetCamera = (): void => {
    const gy = world.sampleWalkableHeight(0, 22);
    player.teleport(0, gy, 22);
    if (!playerMode) {
      controls.target.set(0, gy + 5, -6);
      camera.position.set(54, gy + 38, 72);
      controls.update();
    }
  };
  resetCamera();

  // Optional minimal Physics v1 demonstration pad + dynamic jade orb
  const padGeo = new THREE.CylinderGeometry(2.6, 3.0, 0.7, 16);
  const orbGeo = new THREE.SphereGeometry(0.7, 20, 14);
  const padY = world.sampleWalkableHeight(18, 22);
  const padMesh = new THREE.Mesh(padGeo, world.materials.stone);
  padMesh.position.set(18, padY - 0.35, 22);
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  scene.add(padMesh);

  const orbMesh = new THREE.Mesh(orbGeo, world.materials.jade);
  orbMesh.position.set(18, padY + 4.5, 22);
  orbMesh.castShadow = true;
  scene.add(orbMesh);

  let padBodyId: PhysicsBodyId | undefined;
  let orbBodyId: PhysicsBodyId | undefined;
  try {
    padBodyId = physics.createBody(
      {
        motionType: 'static',
        layer: PhysicsLayers.STATIC,
        shape: { type: 'cylinder', halfHeight: 0.35, radius: 2.8 },
        position: [18, padY - 0.35, 22],
        material: { friction: 0.8, restitution: 0.2 }
      },
      padMesh
    );

    orbBodyId = physics.createBody(
      {
        motionType: 'dynamic',
        layer: PhysicsLayers.DYNAMIC,
        shape: { type: 'sphere', radius: 0.7 },
        position: [18, padY + 4.5, 22],
        mass: 2,
        material: { friction: 0.4, restitution: 0.45 }
      },
      orbMesh
    );
  } catch {
    // Allow running visual world even if physics worker is unavailable
  }

  // On-screen HUD showing mode, mood, seed, world telemetry & controls
  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;bottom:10px;left:10px;background:#10151bd9;color:#e6f0f5;' +
    'padding:10px 12px;font:12px monospace;white-space:pre;pointer-events:none;border-radius:4px;';
  document.body.append(hud);

  // Fullscreen button
const fullscreenBtn = document.createElement('button');

fullscreenBtn.innerHTML = '⛶';
fullscreenBtn.title = 'Toggle Fullscreen';

fullscreenBtn.style.cssText = `
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 10000;
  width: 44px;
  height: 44px;
  border: 1px solid rgba(255,255,255,0.25);
  border-radius: 10px;
  background: rgba(16,21,27,0.85);
  color: white;
  font-size: 26px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
`;

fullscreenBtn.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.error('Fullscreen failed:', error);
  }
});

document.body.append(fullscreenBtn);

  const keys = new Set<string>();
  const onKeyDown = (e: KeyboardEvent): void => {
    if (inventory.isOpen) {
      if (e.code === 'Escape') inventory.close();
      return;
    }
    if (e.code === 'KeyI' && !playerMode) return void inventory.open();
    keys.add(e.code);
    if (e.code === 'Space' && playerMode) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (e.code === player.keyFor('door') && playerMode) collision.toggleDoor(player.position);

    if (e.code === 'KeyM') {
      setPlayerMode(!playerMode);
    }

    if (e.code === 'KeyL') {
      world.cycleLightingMood();
    }

    if (e.code === 'KeyV') {
      world.setWireframe(!world.config.wireframe);
    }

    if (e.code === 'KeyN') {
      seedIndex = (seedIndex + 1) % PRESET_SEEDS.length;
      world.regenerate({ seed: PRESET_SEEDS[seedIndex] }, camera.position.x, camera.position.z);
      const nextY = world.sampleWalkableHeight(18, 22);
      padMesh.position.set(18, nextY - 0.35, 22);
      if (padBodyId !== undefined) {
        physics.updateBody(padBodyId, { position: [18, nextY - 0.35, 22] });
      }
      if (orbBodyId !== undefined) {
        physics.updateBody(orbBodyId, {
          position: [18, nextY + 4.5, 22],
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
        physics.updateBody(orbBodyId, {
          position: [18, padMesh.position.y + 4.9, 22],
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
        ready: Promise.all([heroLoad, worldReady]).then(() => undefined),
    update(deltaSeconds: number): void {
            collision.update(deltaSeconds, scene, player.position);
      if (playerMode) {
        player.update(deltaSeconds, keys, camera, ground);
        collision.resolve(player.position);
        player.group.position.copy(player.position);
        head.copy(player.position).y += 1.6;
        collision.clipCamera(head, camera);
      } else {
        // Free Overview Mode horizontal WASD/Arrow panning
        const moveSpeed = 54 * deltaSeconds;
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
        // Keep player grounded cleanly even while viewing in Overview Mode
        player.update(deltaSeconds, new Set(), camera, ground);
      }

      world.update(deltaSeconds, camera.position);
            if (stableFrames < 30) {
        const chunks = world.getDiagnostics().loadedChunks;
        stableFrames = chunks > 0 && chunks === lastChunks ? stableFrames + 1 : 0;
        lastChunks = chunks;
        if (stableFrames === 30) resolveWorld();
      }

      hudTimer += deltaSeconds;
      if (hudTimer >= 0.2) {
        hudTimer = 0;
        const d = world.getDiagnostics();
        const moodLabel = world.atmosphere?.currentMood.label ?? 'Default';
        hud.textContent =
          `Mode: ${playerMode ? 'PLAYER (Top-Back)' : 'OVERVIEW (Free)'}  |  Mood: ${moodLabel}\n` +
          `Seed: ${d.seed}  |  Chunks: ${d.loadedChunks}  |  Instances: ${d.activeInstances}\n` +
          `M: Toggle Mode | L: Mood | V: Wireframe | N: Seed | R: Reset | E: Door\n` +
          (playerMode
            ? `WASD: Move | Shift: Sprint | Space: Jump | F: Attack | Q: Block | C: Meditate | K: Die | Drag: Orbit | Fullscreen: Top Right`
            : `WASD/Arrows: Pan | Drag/Wheel: Orbit & Zoom`);
      }
    },

    dispose(): void {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      hud.remove();
      inventory.dispose();
      controlsPanel.dispose();
      fullscreenBtn.remove();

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

      player.dispose();
      scene.remove(padMesh, orbMesh);
      padGeo.dispose();
      orbGeo.dispose();
      world.dispose();
    }
  };
}
