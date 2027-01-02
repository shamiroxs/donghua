import * as THREE from 'three';

interface Collider {
  x: number; z: number; hx: number; hz: number;
  cos: number; sin: number; y0: number; y1: number;
  wall: boolean; round: boolean;
}

const RADIUS = 0.4;
const STEP = 0.8;
const RANGE = 30;

/** Lightweight collision for objects near the player only. */
export class CollisionWorld {
  private colliders: Collider[] = [];
  private doors: THREE.Object3D[] = [];
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private timer = 0;

  update(dt: number, root: THREE.Object3D, player: THREE.Vector3): void {
    this.timer -= dt;
    if (this.timer <= 0 || this.last.distanceToSquared(player) > 36) {
      this.timer = 0.4;
      this.last.copy(player);
      this.colliders = [];
      this.doors = [];
      this.walk(root, player);
    }
    for (const door of this.doors) {
      const target = door.userData.door.open ? Math.PI * 0.55 : 0;
      door.rotation.y = THREE.MathUtils.damp(door.rotation.y, target, 8, dt);
    }
  }

  toggleDoor(player: THREE.Vector3): void {
    const position = new THREE.Vector3();
    for (const door of this.doors) {
      door.children[0].getWorldPosition(position);
      if (position.distanceTo(player) > 3) continue;
      const open = !door.userData.door.open;
      door.userData.door.open = open;
      door.children[0].userData.noCollide = open;
      this.timer = 0;
      return;
    }
  }

  private walk(object: THREE.Object3D, player: THREE.Vector3): void {
    if (object.userData.noCollide || !object.visible) return;
    if (object.userData.door) this.doors.push(object);

    if (object instanceof THREE.InstancedMesh) {
      if (object.name !== 'props_rocks') return;
      const matrix = new THREE.Matrix4();
      for (let i = 0; i < object.count; i++) {
        object.getMatrixAt(i, matrix);
        matrix.premultiply(object.matrixWorld);
        this.add(object.geometry, matrix, player, { round: true });
      }
      return;
    }
    if (object instanceof THREE.Mesh) {
      const type = object.geometry.type;
      if (/^(Box|Cylinder|Extrude)Geometry$/.test(type)) {
        this.add(object.geometry, object.matrixWorld, player, {
          round: type === 'CylinderGeometry',
          wall: !!object.userData.wall,
          gap: object.userData.gap as number | undefined
        });
      }
    }
    for (const child of object.children) this.walk(child, player);
  }

  private add(
    geometry: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    player: THREE.Vector3,
    options: { round: boolean; wall?: boolean; gap?: number }
  ): void {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    const center = box.getCenter(new THREE.Vector3()).applyMatrix4(matrix);
    const half = box.getSize(new THREE.Vector3())
      .multiply(new THREE.Vector3().setFromMatrixScale(matrix))
      .multiplyScalar(0.5);

    if (Math.hypot(center.x - player.x, center.z - player.z) - Math.hypot(half.x, half.z) > RANGE) return;
    // Large round platforms (plazas, terraces) are not obstacles.
    if (options.round && half.x > 8 && half.z > 8) return;

    const e = matrix.elements;
    const length = Math.hypot(e[0], e[2]) || 1;
    const base: Collider = {
      x: center.x, z: center.z, hx: half.x, hz: half.z,
      cos: e[0] / length, sin: e[2] / length,
      y0: center.y - half.y, y1: center.y + half.y,
      wall: !!options.wall, round: options.round
    };

    if (!options.gap) {
      this.colliders.push(base);
      return;
    }
    // A wall with a gate: two boxes, one on each side of the opening.
    const hx = (half.x - options.gap) / 2;
    for (const offset of [-options.gap - hx, options.gap + hx]) {
      this.colliders.push({ ...base, hx, x: base.x + offset * base.cos, z: base.z + offset * base.sin });
    }
  }

  /** Highest surface under the point that the player can step onto. */
  groundY(x: number, z: number, feetY: number): number {
    let best = -Infinity;
    for (const c of this.colliders) {
      if (c.wall || c.y1 > feetY + STEP || c.y1 <= best) continue;
      const u = (x - c.x) * c.cos + (z - c.z) * c.sin;
      const v = -(x - c.x) * c.sin + (z - c.z) * c.cos;
      const inside = c.round ? Math.hypot(u, v) <= c.hx : Math.abs(u) <= c.hx && Math.abs(v) <= c.hz;
      if (inside) best = c.y1;
    }
    return best;
  }

  /** Pushes the player out of anything too tall to step onto. */
  resolve(p: THREE.Vector3): void {
    for (const c of this.colliders) {
      if (c.y0 > p.y + 1.8 || c.y1 <= p.y + (c.wall ? 0.05 : STEP)) continue;
      let u = (p.x - c.x) * c.cos + (p.z - c.z) * c.sin;
      let v = -(p.x - c.x) * c.sin + (p.z - c.z) * c.cos;

      if (c.round) {
        const d = Math.hypot(u, v);
        const min = c.hx + RADIUS;
        if (d >= min || d < 1e-5) continue;
        u *= min / d;
        v *= min / d;
      } else {
        const cu = THREE.MathUtils.clamp(u, -c.hx, c.hx);
        const cv = THREE.MathUtils.clamp(v, -c.hz, c.hz);
        const d = Math.hypot(u - cu, v - cv);
        if (d >= RADIUS) continue;
        if (d > 1e-5) {
          u = cu + ((u - cu) * RADIUS) / d;
          v = cv + ((v - cv) * RADIUS) / d;
        } else if (c.hx - Math.abs(u) < c.hz - Math.abs(v)) {
          u = (Math.sign(u) || 1) * (c.hx + RADIUS);
        } else {
          v = (Math.sign(v) || 1) * (c.hz + RADIUS);
        }
      }
      p.x = c.x + u * c.cos - v * c.sin;
      p.z = c.z + u * c.sin + v * c.cos;
    }
  }

  /** Pulls the camera in front of any wall or ceiling between it and the head. */
  clipCamera(head: THREE.Vector3, camera: THREE.Camera): void {
    const ray = new THREE.Ray();
    const box = new THREE.Box3();
    const hit = new THREE.Vector3();
    const length = head.distanceTo(camera.position);
    let nearest = length;

    for (const c of this.colliders) {
      if (Math.max(c.hx, c.hz) < 0.6) continue;
      const dx = head.x - c.x;
      const dz = head.z - c.z;
      const ex = camera.position.x - c.x;
      const ez = camera.position.z - c.z;
      ray.origin.set(dx * c.cos + dz * c.sin, head.y, -dx * c.sin + dz * c.cos);
      ray.direction
        .set(ex * c.cos + ez * c.sin, camera.position.y, -ex * c.sin + ez * c.cos)
        .sub(ray.origin)
        .normalize();
      box.min.set(-c.hx, c.y0, -c.hz);
      box.max.set(c.hx, c.y1, c.hz);
      box.expandByScalar(0.2);
      if (box.containsPoint(ray.origin) || !ray.intersectBox(box, hit)) continue;
      nearest = Math.min(nearest, ray.origin.distanceTo(hit));
    }

    if (nearest >= length) return;
    camera.position.sub(head).setLength(Math.max(0.8, nearest)).add(head);
    camera.lookAt(head);
  }
}