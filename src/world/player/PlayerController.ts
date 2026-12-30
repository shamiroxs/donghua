import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';

/**
 * Third-person Donghua Cultivator Player Controller.
 *
 * Features:
 * - Stylized hanfu robe avatar with animated sleeves, billowing jade silk sash,
 *   bamboo douli straw hat, sword scabbard on back, and glowing jade pendant.
 * - Camera-relative `WASD` movement, `Space` jump with gravity, and smooth
 *   top-back chase camera toggled via hotkey `M`.
 * - Mouse drag in Player Mode orbits camera yaw/pitch behind the player.
 */
export class PlayerController {
  readonly group = new THREE.Group();
  readonly position = new THREE.Vector3(0, 5, 22);

  private readonly velocity = new THREE.Vector3();
  private readonly sleeveL: THREE.Mesh;
  private readonly sleeveR: THREE.Mesh;
  private readonly sash: THREE.Mesh;
  private readonly bodyGroup = new THREE.Group();

  private yaw = Math.PI; // looking toward -Z (facing village gate)
  private camYaw = Math.PI;
  private camPitch = 0.42; // ~24 deg top-back elevated angle
  private camDistance = 12.5;
  private grounded = true;
  private animTime = 0;

  private isDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private active = false;

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (!this.active) return;
    this.isDragging = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.active || !this.isDragging) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.camYaw -= dx * 0.0065;
    this.camPitch = Math.max(0.18, Math.min(1.18, this.camPitch + dy * 0.005));
  };

  private readonly onMouseUp = (): void => {
    this.isDragging = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    this.camDistance = Math.max(5.5, Math.min(26, this.camDistance + e.deltaY * 0.01));
  };

  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly desiredCamPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly moveDir = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();

  constructor(mats: MaterialLibrary) {
    this.group.name = 'donghua_player_cultivator';

    const track = <T extends THREE.BufferGeometry>(g: T): T => {
      this.geos.push(g);
      return g;
    };

    // Lower hanfu flowing skirt/robe
    const skirt = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.32, 0.56, 1.05, 10)),
      mats.hanfuOuter
    );
    skirt.position.y = 0.525;
    skirt.castShadow = true;

    // Inner deep slate-blue tunic
    const torso = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.3, 0.34, 0.68, 8)),
      mats.hanfuInner
    );
    torso.position.y = 1.28;
    torso.castShadow = true;

    // Flowing wide sleeves
    const sleeveGeo = track(new THREE.CylinderGeometry(0.12, 0.22, 0.62, 6));
    this.sleeveL = new THREE.Mesh(sleeveGeo, mats.hanfuOuter);
    this.sleeveL.position.set(-0.42, 1.22, 0);
    this.sleeveL.rotation.z = 0.22;
    this.sleeveL.castShadow = true;

    this.sleeveR = new THREE.Mesh(sleeveGeo, mats.hanfuOuter);
    this.sleeveR.position.set(0.42, 1.22, 0);
    this.sleeveR.rotation.z = -0.22;
    this.sleeveR.castShadow = true;

    // Translucent jade silk sash billowing behind the back
    this.sash = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.24, 1.35, 1, 4)),
      mats.silkSash
    );
    this.sash.position.set(0, 1.05, -0.38);
    this.sash.rotation.x = 0.38;

    // Head + bamboo douli straw hat
    const head = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.22, 10, 8)),
      mats.marble
    );
    head.position.y = 1.82;
    head.castShadow = true;

    const hat = new THREE.Mesh(
      track(new THREE.ConeGeometry(0.66, 0.3, 14)),
      mats.strawHat
    );
    hat.position.y = 2.02;
    hat.castShadow = true;

    // Diagonal cultivator sword scabbard + jade spirit pendant
    const scabbard = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.08, 1.65, 0.08)),
      mats.darkWood
    );
    scabbard.position.set(0.06, 1.35, -0.26);
    scabbard.rotation.z = -0.58;
    scabbard.castShadow = true;

    const hilt = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.28, 0.07, 0.07)),
      mats.jade
    );
    hilt.position.set(0.5, 2.04, -0.26);
    hilt.rotation.z = -0.58;

    const pendant = new THREE.Mesh(
      track(new THREE.OctahedronGeometry(0.09, 0)),
      mats.jade
    );
    pendant.position.set(0.24, 0.96, 0.3);

    this.bodyGroup.add(
      skirt,
      torso,
      this.sleeveL,
      this.sleeveR,
      this.sash,
      head,
      hat,
      scabbard,
      hilt,
      pendant
    );
    this.group.add(this.bodyGroup);

    if (typeof window !== 'undefined') {
      window.addEventListener('mousedown', this.onMouseDown);
      window.addEventListener('mousemove', this.onMouseMove);
      window.addEventListener('mouseup', this.onMouseUp);
      window.addEventListener('wheel', this.onWheel, { passive: true });
    }
  }

  /** Enables or disables player chase-camera mouse handling. */
  setActive(active: boolean): void {
    this.active = active;
    if (!active) {
      this.isDragging = false;
    }
  }

  /** Places player on surface at `(x, z)` and clears momentum. */
  teleport(x: number, groundY: number, z: number): void {
    this.position.set(x, groundY, z);
    this.velocity.set(0, 0, 0);
    this.grounded = true;
    this.group.position.copy(this.position);
  }

  /** Triggers a jump when grounded. */
  jump(): void {
    if (this.grounded) {
      this.velocity.y = 11.2;
      this.grounded = false;
    }
  }

  /**
   * Advances movement, gravity, robe/sash animation, and smooth over-the-back camera.
   */
  update(
    deltaSeconds: number,
    keys: ReadonlySet<string>,
    camera: THREE.PerspectiveCamera,
    sampleGroundY: (x: number, z: number) => number
  ): void {
    const dt = Math.min(0.05, deltaSeconds);
    this.animTime += dt;

    let moving = false;
    if (this.active) {
      // Camera-relative horizontal basis
      this.forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      this.right.set(this.forward.z, 0, -this.forward.x);

      this.moveDir.set(0, 0, 0);
      if (keys.has('KeyW') || keys.has('ArrowUp')) this.moveDir.add(this.forward);
      if (keys.has('KeyS') || keys.has('ArrowDown')) this.moveDir.sub(this.forward);
      if (keys.has('KeyD') || keys.has('ArrowRight')) this.moveDir.sub(this.right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) this.moveDir.add(this.right);

      if (this.moveDir.lengthSq() > 1e-4) {
        moving = true;
        this.moveDir.normalize();
        const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 21 : 12.5;
        this.position.x += this.moveDir.x * speed * dt;
        this.position.z += this.moveDir.z * speed * dt;

        // Smoothly rotate character toward movement direction
        const targetYaw = Math.atan2(this.moveDir.x, this.moveDir.z);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, dt * 11);
      }

      if (keys.has('Space')) {
        this.jump();
      }
    }

    // Gravity & ground surface clamping
    const groundY = sampleGroundY(this.position.x, this.position.z);
    this.velocity.y -= 28 * dt;
    this.position.y += this.velocity.y * dt;

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else if (this.position.y > groundY + 0.12) {
      this.grounded = false;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Secondary motion: sleeves, sash ribbon, gentle bobbing
    const stride = moving && this.grounded ? 1 : 0;
    this.bodyGroup.position.y = stride * Math.abs(Math.sin(this.animTime * 11)) * 0.12;
    this.sleeveL.rotation.x = Math.sin(this.animTime * 10) * 0.35 * stride;
    this.sleeveR.rotation.x = -Math.sin(this.animTime * 10) * 0.35 * stride;
    this.sash.rotation.x = 0.32 + stride * 0.48 + Math.sin(this.animTime * 5.2) * 0.14;
    this.sash.rotation.z = Math.sin(this.animTime * 3.8) * 0.12;

    // Smooth top-back third-person camera
    if (this.active) {
      const horiz = Math.cos(this.camPitch) * this.camDistance;
      const vert = Math.sin(this.camPitch) * this.camDistance + 2.4;

      this.desiredCamPos.set(
        this.position.x - Math.sin(this.camYaw) * horiz,
        this.position.y + vert,
        this.position.z - Math.cos(this.camYaw) * horiz
      );

      camera.position.lerp(this.desiredCamPos, Math.min(1, dt * 8.5));
      this.lookTarget.set(this.position.x, this.position.y + 1.85, this.position.z);
      camera.lookAt(this.lookTarget);
    }
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('mousedown', this.onMouseDown);
      window.removeEventListener('mousemove', this.onMouseMove);
      window.removeEventListener('mouseup', this.onMouseUp);
      window.removeEventListener('wheel', this.onWheel);
    }
    for (const g of this.geos) {
      g.dispose();
    }
    this.geos.length = 0;
    this.group.parent?.remove(this.group);
    this.group.clear();
  }
}
