import * as THREE from 'three';
import type { AssetManager } from '../../core/AssetManager';
import type { ModelInstance } from '../../assets/ModelInstance';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { actionList, clipsFor, keyFor, loadManifest, sharedClips } from '../../inventory/actions';
import { bonesOf, retarget } from '../../inventory/Inventory';

const HERO_URL = `${import.meta.env.BASE_URL}assets/hero.glb`;
const HERO_HEIGHT = 2.1;
const RUN_SPEED = 6;
const SPRINT_SPEED = 11;

//type Clip = 'Idle' | 'Slow_Run' | 'Run' | 'Jump' | 'Attack' | 'Block' | 'Death' | 'Meditate';

/**
 * Third-person hero. WASD move, Shift sprint, Space jump, F attack,
 * Q (hold) block, C meditate, K death, drag to orbit.
 */
export class PlayerController {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3(0, 5, 22);

  private instance?: ModelInstance;
  private mixer?: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private sources: readonly THREE.AnimationClip[] = [];
  private bones = new Map<string, THREE.Object3D>();
  private bind: Record<string, string> = {};
  private emote = '';
  private current?: THREE.AnimationAction;

  private velocityY = 0;
  private yaw = Math.PI;
  private camYaw = Math.PI;
  private camPitch = 0.28;
  private camDistance = 4.2;
  private jumping = false;
  private attacking = false;
  private meditating = false;
  private dead = false;
  private previousKeys = new Set<string>();

  private active = false;
  private disposed = false;
  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private readonly desiredCamPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly moveDir = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

    private dragDistance = 0;

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.active || e.button !== 0) return;
    if (
      document.fullscreenElement &&
      !document.pointerLockElement &&
      e.target instanceof HTMLCanvasElement
    ) {
            void Promise.resolve(e.target.requestPointerLock()).catch(() => {});
    }
    this.isDragging = true;
    this.dragDistance = 0;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.active) return;
    if (document.pointerLockElement) {
      this.look(e.movementX, e.movementY);
    } else if (this.isDragging && !document.fullscreenElement) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.dragDistance += Math.abs(dx) + Math.abs(dy);
      this.look(dx, dy);
    }
  };

  private readonly onMouseUp = (): void => {
  this.isDragging = false;
};

  private look(dx: number, dy: number): void {
    this.camYaw -= dx * 0.0065;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, -0.3, 1.18);
  }

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    this.camDistance = THREE.MathUtils.clamp(this.camDistance + e.deltaY * 0.006, 2, 26);
  };

  constructor() {
    this.group.name = 'donghua_player_cultivator';
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
  }

  async load(assets: AssetManager): Promise<void> {
    const instance = await assets.createInstance(HERO_URL, { name: 'hero' });
    if (this.disposed) {
      instance.dispose();
      return;
    }
    this.instance = instance;
    const model = instance.object;

    // Normalise height and put the feet on the ground.
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const scale = HERO_HEIGHT / (box.max.y - box.min.y);
    model.scale.multiplyScalar(scale);
    model.position.y = -box.min.y * scale;

    model.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    });

    this.mixer = new THREE.AnimationMixer(model);
    this.sources = instance.animations;
    this.bones = bonesOf(model); // before adding to group
    await this.configure();
    this.group.add(model);
    this.play('Idle');
  }

  /** Physics drives the jump, so hold the hips at their first-frame position. */
  private lockHips(source: THREE.AnimationClip): THREE.AnimationClip {
    const clip = source.clone();
    for (const track of clip.tracks) {
      if (!/Hips\.position$/.test(track.name)) continue;
      const values = track.values.slice();
      for (let i = 3; i < values.length; i++) values[i] = values[i % 3];
      track.values = values;
    }
    return clip;
  }

  keyFor(id: string): string { return this.bind[id] ?? ''; }

  /** Re-reads assignments and keys. */
  async configure(): Promise<void> {
    const data = await loadManifest();
    this.bind = Object.fromEntries(actionList(data).map((a) => [a.id, keyFor(a)]));
    const model = data.models.find((m) => m.id === 'hero');
    if (!model || !this.mixer) return;
    const next = new Map<string, THREE.AnimationAction>();
    for (const [id, name] of Object.entries(clipsFor(model))) {
      let clip = this.sources.find((c) => c.name === name);
      const anim = data.animations.find((a) => a.id === name);
      if (!clip && anim) {
        let raw = sharedClips.get(name);
        if (!raw) {
          raw = (await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}assets/${anim.file}`).catch(() => undefined))?.animations[0];
          if (raw) sharedClips.set(name, raw);
        }
        if (raw) clip = retarget(raw, anim.hips, this.bones).clip;
      }
      if (clip) next.set(id, this.mixer.clipAction(id === 'jump' ? this.lockHips(clip) : clip));
    }
    this.mixer.stopAllAction();
    this.current = undefined;
    this.actions.clear();
    next.forEach((action, id) => this.actions.set(id, action));
  }

  private play(id: string): void {
    const next = this.actions.get(id);
    if (!next || next === this.current) return;
    const once = !['idle', 'walk', 'run', 'block', 'meditate'].includes(id);
    next.reset().setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.setEffectiveTimeScale(id === 'meditate' ? 0.1 : id === 'attack' ? 2 : 1).setEffectiveWeight(1).fadeIn(0.18).play();
    this.current?.fadeOut(0.18);
    this.current = next;
  }

  setActive(active: boolean): void {
    this.active = active;
    if (active) return;
    this.isDragging = false;
    if (document.pointerLockElement) document.exitPointerLock();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }

  /** Also revives the hero. */
  teleport(x: number, groundY: number, z: number): void {
    this.position.set(x, groundY, z);
    this.velocityY = 0;
    this.jumping = this.attacking = this.meditating = this.dead = false;
    this.group.position.copy(this.position);
  }

  jump(): void {
    if (this.jumping || this.dead) return;
    this.velocityY = 11.2;
    this.jumping = true;
    this.attacking = this.meditating = false;
  }

  update(
    deltaSeconds: number,
    keys: ReadonlySet<string>,
    camera: THREE.PerspectiveCamera,
    sampleGroundY: (x: number, z: number) => number
  ): void {
    const dt = Math.min(0.05, deltaSeconds);
    const pressed = (code: string) => keys.has(code) && !this.previousKeys.has(code);
    let moving = false;
    let sprinting = false;
    let blocking = false;

    if (this.active && !this.dead) {
      if (pressed(this.bind.death)) {
        this.dead = true;
        this.attacking = this.meditating = false;
      } else {
        blocking = keys.has(this.bind.block) && !this.jumping;
        if (pressed(this.bind.attack) && !this.jumping && !blocking) {
          this.attacking = true;
          this.meditating = false;
        }
        if (pressed(this.bind.meditate) && !this.jumping) this.meditating = !this.meditating;
        const custom = Object.keys(this.bind).find((id) =>
          (id === 'door' || !['run', 'jump', 'attack', 'block', 'meditate', 'death'].includes(id)) && pressed(this.bind[id]));
        if (custom && this.actions.has(custom)) this.emote = custom;
        if (keys.has(this.bind.jump) && !blocking) this.jump();

        this.forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
        this.right.set(this.forward.z, 0, -this.forward.x);
        this.moveDir.set(0, 0, 0);
        if (keys.has('KeyW') || keys.has('ArrowUp')) this.moveDir.add(this.forward);
        if (keys.has('KeyS') || keys.has('ArrowDown')) this.moveDir.sub(this.forward);
        if (keys.has('KeyD') || keys.has('ArrowRight')) this.moveDir.sub(this.right);
        if (keys.has('KeyA') || keys.has('ArrowLeft')) this.moveDir.add(this.right);

        if (this.moveDir.lengthSq() > 1e-4 && !blocking && !this.attacking) {
          moving = true;
          this.meditating = false;
          sprinting = keys.has(this.bind.run) || (this.bind.run === 'ShiftLeft' && keys.has('ShiftRight'));
          this.moveDir.normalize();
          const speed = sprinting ? SPRINT_SPEED : RUN_SPEED;
          this.position.addScaledVector(this.moveDir, speed * dt);

          let diff = Math.atan2(this.moveDir.x, this.moveDir.z) - this.yaw;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          this.yaw += diff * Math.min(1, dt * 11);
        }
      }
    }
    this.previousKeys = new Set(keys);

    const groundY = sampleGroundY(this.position.x, this.position.z);
    this.velocityY -= 28 * dt;
    this.position.y += this.velocityY * dt;
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocityY = 0;
      this.jumping = false;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    if (moving || this.jumping || this.attacking || this.dead) this.emote = '';
    const state = this.dead ? 'death' : this.jumping ? 'jump' : this.attacking ? 'attack' : blocking ? 'block'
      : this.emote || (this.meditating ? 'meditate' : moving ? (sprinting ? 'run' : 'walk') : 'idle');
    this.play(state);

    this.mixer?.update(dt);
    if (this.attacking && !this.actions.get('attack')?.isRunning()) this.attacking = false;
    if (this.emote && !this.actions.get(this.emote)?.isRunning()) this.emote = '';

    if (this.active) {
      const horiz = Math.cos(this.camPitch) * this.camDistance;
      this.desiredCamPos.set(
        this.position.x - Math.sin(this.camYaw) * horiz,
        this.position.y + Math.sin(this.camPitch) * this.camDistance + 2.4,
        this.position.z - Math.cos(this.camYaw) * horiz
      );
      camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 8.5));
      this.lookTarget.set(this.position.x, this.position.y + 1.45, this.position.z);
      camera.lookAt(this.lookTarget);
    }
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    this.mixer?.stopAllAction();
    this.instance?.dispose();
    this.group.removeFromParent();
  }
}