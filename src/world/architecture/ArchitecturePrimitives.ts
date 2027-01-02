import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';

/**
 * Shared procedural geometry helpers for signature Chinese Donghua architecture:
 * - Curved upturned-eave hip & gable roofs (feiyan)
 * - Moon gates, lattice windows, timber balconies
 * - Hanging silk lanterns, stone garden lanterns, bronze brazier fire bowls
 */

/** Cached geometry registry per `ArchitecturePrimitives` instance for low memory usage. */
export class ArchitecturePrimitives {
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly lanternGeo: THREE.SphereGeometry;
  private readonly lanternCapGeo: THREE.CylinderGeometry;
  private readonly flameGeo: THREE.ConeGeometry;
  private readonly bowlGeo: THREE.CylinderGeometry;
  private readonly stoneLanternPostGeo: THREE.BoxGeometry;
  private readonly roofCache = new Map<string, THREE.BufferGeometry>();

  constructor(private readonly mats: MaterialLibrary) {
    this.lanternGeo = this.track(new THREE.SphereGeometry(0.32, 10, 8));
    this.lanternGeo.scale(1, 1.25, 1);
    this.lanternCapGeo = this.track(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 8));
    this.flameGeo = this.track(new THREE.ConeGeometry(0.32, 0.72, 7));
    this.bowlGeo = this.track(new THREE.CylinderGeometry(0.58, 0.3, 0.42, 8));
    this.stoneLanternPostGeo = this.track(new THREE.BoxGeometry(0.28, 1.35, 0.28));
  }

  track<T extends THREE.BufferGeometry>(geo: T): T {
    this.geos.push(geo);
    return geo;
  }

  /**
   * Builds a curved traditional Chinese hip roof with concave slope and upturned
   * flying corner eaves (`feiyan`).
   */
  getCurvedRoofGeometry(
    width: number,
    depth: number,
    height: number,
    eaveFlare = 0.55
  ): THREE.BufferGeometry {
    const key = `${width.toFixed(1)}_${depth.toFixed(1)}_${height.toFixed(1)}_${eaveFlare.toFixed(2)}`;
    const cached = this.roofCache.get(key);
    if (cached) return cached;

    const segs = 12;
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const positions = new Float32Array((segs + 1) * (segs + 1) * 3);
    const uvs = new Float32Array((segs + 1) * (segs + 1) * 2);
    const indices: number[] = [];

    let p = 0;
    for (let iz = 0; iz <= segs; iz++) {
      const vz = iz / segs;
      const nz = vz * 2 - 1; // -1..1
      for (let ix = 0; ix <= segs; ix++) {
        const vx = ix / segs;
        const nx = vx * 2 - 1; // -1..1

        const ax = Math.abs(nx);
        const az = Math.abs(nz);
        const edgeDist = Math.max(ax, az); // 0 center -> 1 rim
        const cornerFactor = Math.pow(ax * az, 1.45); // sharp at 4 corners

        // Concave drooping roof slope + upward corner kick
        const slopeY = height * Math.pow(1 - edgeDist, 1.48);
        const eaveLift = Math.pow(edgeDist, 2.8) * eaveFlare * 0.35 + cornerFactor * eaveFlare;

        // Subtle outward flare at corners for crisp Donghua silhouette
        const flareScale = 1 + cornerFactor * 0.14;
        positions[p * 3] = nx * hw * flareScale;
        positions[p * 3 + 1] = slopeY + eaveLift;
        positions[p * 3 + 2] = nz * hd * flareScale;

        uvs[p * 2] = vx;
        uvs[p * 2 + 1] = vz;
        p++;
      }
    }

    for (let iz = 0; iz < segs; iz++) {
      for (let ix = 0; ix < segs; ix++) {
        const a = iz * (segs + 1) + ix;
        const b = a + 1;
        const c = a + (segs + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    this.roofCache.set(key, geo);
    this.geos.push(geo);
    return geo;
  }

  /** Creates a glowing paper/silk lantern with calligraphy emissive map. */
  createLantern(color: 'red' | 'amber' = 'red', scale = 1): THREE.Group {
    const g = new THREE.Group();
    const mat = color === 'red' ? this.mats.lanternRed : this.mats.lanternAmber;
    const body = new THREE.Mesh(this.lanternGeo, mat);
    body.scale.setScalar(scale);
    g.add(body);

    const top = new THREE.Mesh(this.lanternCapGeo, this.mats.darkWood);
    top.position.y = 0.38 * scale;
    top.scale.setScalar(scale);
    const bot = new THREE.Mesh(this.lanternCapGeo, this.mats.darkWood);
    bot.position.y = -0.38 * scale;
    bot.scale.setScalar(scale);
    g.add(top, bot);
    return g;
  }

  /** Creates a traditional stone garden lantern (*shidenglong*) with glowing core. */
  createStoneLantern(): THREE.Group {
    const g = new THREE.Group();
    const base = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.65, 0.25, 0.65)), this.mats.stone);
    base.position.y = 0.125;
    base.receiveShadow = true;

    const post = new THREE.Mesh(this.stoneLanternPostGeo, this.mats.stone);
    post.position.y = 0.9;
    post.castShadow = true;

    const core = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(0.42, 0.42, 0.42)),
      this.mats.lanternAmber
    );
    core.position.y = 1.75;

    const cap = new THREE.Mesh(
      this.getCurvedRoofGeometry(1.15, 1.15, 0.35, 0.16),
      this.mats.stone
    );
    cap.position.y = 1.96;
    cap.castShadow = true;

    g.add(base, post, core, cap);
    return g;
  }

  /** Creates a bronze brazier fire bowl (returns flame mesh ref for flicker animation). */
  createBrazier(scale = 1): { group: THREE.Group; flame: THREE.Mesh } {
    const group = new THREE.Group();
    const stand = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.22, 0.36, 0.85, 6)),
      this.mats.bronze
    );
    stand.position.y = 0.425;
    stand.castShadow = true;

    const bowl = new THREE.Mesh(this.bowlGeo, this.mats.bronze);
    bowl.position.y = 1.02;
    bowl.castShadow = true;

    const flame = new THREE.Mesh(this.flameGeo, this.mats.fireGlow);
    flame.position.y = 1.48;

    group.add(stand, bowl, flame);
    group.scale.setScalar(scale);
    return { group, flame };
  }

  /** Creates a plaster courtyard wall pierced by a circular Chinese Moon Gate. */
  createMoonGateWall(width = 7.5, height = 3.8, radius = 1.45): THREE.Group {
    const g = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(width / 2, height);
    shape.lineTo(-width / 2, height);
    shape.closePath();

    const hole = new THREE.Path();
    hole.absarc(0, radius + 0.1, radius, 0, Math.PI * 2, true);
    shape.holes.push(hole);

    const wallGeo = this.track(new THREE.ExtrudeGeometry(shape, { depth: 0.52, bevelEnabled: false }));
    wallGeo.translate(0, 0, -0.26);
    const wall = new THREE.Mesh(wallGeo, this.mats.plaster);
    wall.castShadow = true;
    wall.receiveShadow = true;
    wall.userData.gap = radius * 0.85;

    const coping = new THREE.Mesh(
      this.track(new THREE.BoxGeometry(width + 0.6, 0.28, 0.92)),
      this.mats.roofTile
    );
    coping.position.y = height + 0.14;
    coping.castShadow = true;

    g.add(wall, coping);
    return g;
  }

  /** Creates a carved wooden hanging calligraphy banner. */
  createBanner(height = 2.6, width = 0.72): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.04, 0.04, width + 0.24, 6)),
      this.mats.darkWood
    );
    pole.rotation.z = Math.PI / 2;
    pole.position.y = height;

    const cloth = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(width, height)),
      this.mats.silkBanner
    );
    cloth.position.y = height * 0.5;
    g.add(pole, cloth);
    return g;
  }

  /** Creates a glowing wooden lattice window frame. */
  createLatticeWindow(w = 1.6, h = 1.3): THREE.Group {
    const g = new THREE.Group();
    const pane = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(w, h)),
      this.mats.paperWindow
    );
    g.add(pane);

    const frameMat = this.mats.darkWood;
    const hBar = this.track(new THREE.BoxGeometry(w + 0.14, 0.08, 0.1));
    const vBar = this.track(new THREE.BoxGeometry(0.08, h + 0.14, 0.1));
    for (const py of [-h / 2, 0, h / 2]) {
      const m = new THREE.Mesh(hBar, frameMat);
      m.position.set(0, py, 0.02);
      g.add(m);
    }
    for (const px of [-w / 2, 0, w / 2]) {
      const m = new THREE.Mesh(vBar, frameMat);
      m.position.set(px, 0, 0.02);
      g.add(m);
    }
    return g;
  }

  /** Creates a simple stepped stone staircase rising along +Y toward -Z. */
  createStaircase(width: number, height: number, depth: number, steps = 6): THREE.Group {
    const g = new THREE.Group();
    const stepH = height / steps;
    const stepD = depth / steps;
    for (let i = 0; i < steps; i++) {
      const h = stepH * (i + 1);
      const step = new THREE.Mesh(
        this.track(new THREE.BoxGeometry(width, h, stepD)),
        this.mats.stone
      );
      step.position.set(0, h * 0.5, depth * 0.5 - stepD * (i + 0.5));
      step.receiveShadow = true;
      step.castShadow = true;
      g.add(step);
    }
    return g;
  }

  dispose(): void {
    for (const g of this.geos) {
      g.dispose();
    }
    this.geos.length = 0;
    this.roofCache.clear();
  }
}
