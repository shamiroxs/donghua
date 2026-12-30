import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import type { WorldSeedStreams } from '../WorldSeed';

/**
 * Ambient Donghua life & mythic spirit accents:
 * - Soaring cranes / swallows circling sect peaks & pagodas (GPU instanced)
 * - Swimming koi / carp in the starter lake/bay (GPU instanced)
 * - Ink-scaled sky spirit dragon slowly coiling around the floating palace peak
 * - Glowing fireflies / drifting spirit pollen particles
 * - Distant stylized monks/villagers inside courtyards
 */
export class AmbientLifeManager {
  readonly group = new THREE.Group();

  private readonly birdGeo: THREE.BufferGeometry;
  private readonly birdMat: THREE.MeshStandardMaterial;
  private birds?: THREE.InstancedMesh;
  private birdAngles: number[] = [];

  private readonly koiGeo: THREE.ConeGeometry;
  private readonly koiMat: THREE.MeshStandardMaterial;
  private koi?: THREE.InstancedMesh;

  private readonly villagerGeo: THREE.CylinderGeometry;
  private readonly villagerMat: THREE.MeshStandardMaterial;
  private villagers?: THREE.InstancedMesh;

  private readonly fireflyGeo: THREE.BufferGeometry;
  private readonly fireflyMat: THREE.PointsMaterial;
  private fireflies?: THREE.Points;

  private readonly dragonGroup = new THREE.Group();
  private readonly dragonSegments: THREE.Mesh[] = [];
  private readonly dragonSegGeo: THREE.SphereGeometry;
  private readonly dragonMat: THREE.MeshStandardMaterial;

  private readonly dummy = new THREE.Object3D();
  private elapsed = 0;

  constructor(private readonly mats: MaterialLibrary) {
    this.group.name = 'donghua_ambient_life';

    // Simple V-shaped crane/swallow silhouette
    this.birdGeo = new THREE.BufferGeometry();
    this.birdGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array([
          0, 0, 0.45, -1.25, 0.25, -0.35, 0, 0, -0.25,
          0, 0, 0.45, 0, 0, -0.25, 1.25, 0.25, -0.35
        ]),
        3
      )
    );
    this.birdGeo.computeVertexNormals();
    this.birdMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f0,
      roughness: 0.7,
      side: THREE.DoubleSide
    });

    this.koiGeo = new THREE.ConeGeometry(0.18, 0.85, 5);
    this.koiGeo.rotateX(Math.PI / 2);
    this.koiMat = new THREE.MeshStandardMaterial({
      color: 0xf06538,
      emissive: 0x451205,
      roughness: 0.4
    });

    this.villagerGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.65, 6);
    this.villagerGeo.translate(0, 0.825, 0);
    this.villagerMat = new THREE.MeshStandardMaterial({
      color: 0xd9d2c5,
      roughness: 0.82
    });

    this.fireflyGeo = new THREE.BufferGeometry();
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xffeba8,
      size: 0.85,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      map: mats.textures.softParticle ?? null
    });

    this.dragonSegGeo = new THREE.SphereGeometry(1.15, 8, 6);
    this.dragonMat = new THREE.MeshStandardMaterial({
      color: 0x1a2836,
      emissive: 0x1d5466,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.35
    });
  }

  populate(seeds: WorldSeedStreams, terrain: TerrainGenerator, seaLevel: number): void {
    this.clear();
    const rng = seeds.createStream('fx').fork('ambient_life');

    // 1. Soaring cranes / swallows circling the sect & floating ruin
    const birdCount = 24;
    this.birds = new THREE.InstancedMesh(this.birdGeo, this.birdMat, birdCount);
    this.birdAngles = Array.from({ length: birdCount }, () => rng.next() * Math.PI * 2);
    this.group.add(this.birds);

    // 2. Swimming koi/carp near the timber dock
    const koiCount = 14;
    this.koi = new THREE.InstancedMesh(this.koiGeo, this.koiMat, koiCount);
    this.koi.userData.seaLevel = seaLevel;
    this.group.add(this.koi);

    // 3. Distant monks / villagers along village plaza & city gate
    const crowdCoords: ReadonlyArray<readonly [number, number]> = [
      [-2, 3], [4, 2], [-7, 9], [8, 8], [1, -4],
      [-74, -44], [-80, -40], [84, -52], [90, -56]
    ];
    this.villagers = new THREE.InstancedMesh(this.villagerGeo, this.villagerMat, crowdCoords.length);
    for (let i = 0; i < crowdCoords.length; i++) {
      const [vx, vz] = crowdCoords[i];
      const vy = terrain.sampleHeight(vx, vz);
      this.dummy.position.set(vx, vy + 0.12, vz);
      this.dummy.rotation.set(0, rng.next() * Math.PI * 2, 0);
      this.dummy.scale.setScalar(rng.range(0.92, 1.08));
      this.dummy.updateMatrix();
      this.villagers.setMatrixAt(i, this.dummy.matrix);
    }
    this.villagers.instanceMatrix.needsUpdate = true;
    this.group.add(this.villagers);

    // 4. Fireflies & drifting pollen particles
    const pCount = 180;
    const pos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pos[i * 3] = rng.range(-100, 100);
      pos[i * 3 + 1] = seaLevel + rng.range(1.5, 22);
      pos[i * 3 + 2] = rng.range(-100, 100);
    }
    this.fireflyGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.fireflies = new THREE.Points(this.fireflyGeo, this.fireflyMat);
    this.group.add(this.fireflies);

    // 5. Mythic coiled sky Spirit Dragon gliding high around the sect peak
    this.dragonGroup.name = 'mythic_spirit_dragon';
    for (let i = 0; i < 16; i++) {
      const seg = new THREE.Mesh(this.dragonSegGeo, i === 0 ? this.mats.jade : this.dragonMat);
      const s = 1 - (i / 16) * 0.65;
      seg.scale.set(s, s * 0.85, s * 1.35);
      this.dragonGroup.add(seg);
      this.dragonSegments.push(seg);
    }
    this.group.add(this.dragonGroup);
  }

  update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
    const t = this.elapsed;

    // Animate soaring cranes
    if (this.birds) {
      for (let i = 0; i < this.birdAngles.length; i++) {
        const a = this.birdAngles[i] + t * (0.22 + (i % 5) * 0.03);
        const r = 38 + (i % 6) * 14;
        const cx = i % 2 === 0 ? 18 : 72;
        const cz = i % 2 === 0 ? -42 : -60;
        const y = 34 + (i % 4) * 7 + Math.sin(t * 1.4 + i) * 1.8;
        this.dummy.position.set(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
        this.dummy.rotation.set(0, -a, Math.sin(t * 5 + i) * 0.14);
        this.dummy.scale.setScalar(1.25);
        this.dummy.updateMatrix();
        this.birds.setMatrixAt(i, this.dummy.matrix);
      }
      this.birds.instanceMatrix.needsUpdate = true;
    }

    // Animate swimming koi
    if (this.koi) {
      const sy = (this.koi.userData.seaLevel as number) - 0.1;
      for (let i = 0; i < this.koi.count; i++) {
        const a = t * 0.55 + i * 0.85;
        const r = 5 + (i % 4) * 3.2;
        this.dummy.position.set(22 + Math.cos(a) * r, sy, 44 + Math.sin(a) * r);
        this.dummy.rotation.set(0, -a, 0);
        this.dummy.scale.setScalar(0.95);
        this.dummy.updateMatrix();
        this.koi.setMatrixAt(i, this.dummy.matrix);
      }
      this.koi.instanceMatrix.needsUpdate = true;
    }

    // Animate drifting fireflies/pollen
    if (this.fireflies) {
      this.fireflies.position.y = Math.sin(t * 0.7) * 1.2;
      this.fireflies.rotation.y = t * 0.015;
    }

    // Animate coiling ink-scaled sky dragon around floating palace
    for (let i = 0; i < this.dragonSegments.length; i++) {
      const phase = t * 0.42 - i * 0.13;
      const r = 28 + Math.sin(phase * 1.6) * 5;
      this.dragonSegments[i].position.set(
        86 + Math.cos(phase) * r,
        46 + Math.sin(phase * 2.0) * 6.5,
        -64 + Math.sin(phase) * r
      );
    }
  }

  clear(): void {
    this.birds?.dispose();
    this.birds = undefined;
    this.koi?.dispose();
    this.koi = undefined;
    this.villagers?.dispose();
    this.villagers = undefined;
    this.fireflies = undefined;
    this.dragonGroup.clear();
    this.dragonSegments.length = 0;
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    this.birdGeo.dispose();
    this.birdMat.dispose();
    this.koiGeo.dispose();
    this.koiMat.dispose();
    this.villagerGeo.dispose();
    this.villagerMat.dispose();
    this.fireflyGeo.dispose();
    this.fireflyMat.dispose();
    this.dragonSegGeo.dispose();
    this.dragonMat.dispose();
    this.group.parent?.remove(this.group);
  }
}
