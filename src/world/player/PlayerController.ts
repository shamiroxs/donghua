import * as THREE from 'three';
import type { AssetManager } from '../../core/AssetManager';
import type { ModelInstance } from '../../assets/ModelInstance';

const HERO_URL = `${import.meta.env.BASE_URL}assets/hero.glb`;
const HERO_HEIGHT = 2.1;
const RUN_SPEED = 6;
const SPRINT_SPEED = 11;

type Clip = 'Idle' | 'Slow_Run' | 'Run' | 'Jump' | 'Attack' | 'Block' | 'Death' | 'Meditate';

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
    const clicked = this.isDragging && this.dragDistance < 5;
    this.isDragging = false;
    if (!this.active || !clicked) return;

    // A click (not a drag) enters fullscreen and captures the mouse.
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    if (!document.pointerLockElement) {
      void Promise.resolve(document.body.requestPointerLock()).catch(() => {});
    }
  };

  private look(dx: number, dy: number): void {
    this.camYaw -= dx * 0.0065;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, 0.18, 1.18);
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
    for (const source of instance.animations) {
      const clip = source.name === 'Jump' ? this.lockHips(source) : source;
      const action = this.mixer.clipAction(clip);
      if (['Jump', 'Attack', 'Death'].includes(source.name)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(source.name, action);
    }
    this.actions.get('Meditate')?.setEffectiveTimeScale(0.1);
    
    this.actions.get('Attack')?.setEffectiveTimeScale(2);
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

  private play(name: Clip): void {
    const next = this.actions.get(name);
    if (!next || next === this.current) return;
    const timeScale = next.getEffectiveTimeScale() || 1;
    next.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).fadeIn(0.18).play();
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
      if (pressed('KeyK')) {
        this.dead = true;
        this.attacking = this.meditating = false;
      } else {
        blocking = keys.has('KeyQ') && !this.jumping;
        if (pressed('KeyF') && !this.jumping && !blocking) {
          this.attacking = true;
          this.meditating = false;
        }
        if (pressed('KeyC') && !this.jumping) this.meditating = !this.meditating;
        if (keys.has('Space') && !blocking) this.jump();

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
          sprinting = keys.has('ShiftLeft') || keys.has('ShiftRight');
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

    if (this.dead) this.play('Death');
    else if (this.jumping) this.play('Jump');
    else if (this.attacking) this.play('Attack');
    else if (blocking) this.play('Block');
    else if (this.meditating) this.play('Meditate');
    else if (moving) this.play(sprinting ? 'Run' : 'Slow_Run');
    else this.play('Idle');

    this.mixer?.update(dt);
    if (this.attacking && !this.actions.get('Attack')?.isRunning()) this.attacking = false;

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