import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import type { WorldSeedStreams } from '../WorldSeed';

/**
 * GPU-instanced Bamboo Grove generator with segmented culms and feathery
 * subsurface-scattering leaf canopies swaying gently in the mountain breeze.
 */
export class BambooGroveManager {
  readonly group = new THREE.Group();
  private readonly culmGeo: THREE.CylinderGeometry;
  private readonly leafGeo: THREE.ConeGeometry;
  private culmMesh?: THREE.InstancedMesh;
  private leafMesh?: THREE.InstancedMesh;
  private elapsed = 0;

  constructor(private readonly mats: MaterialLibrary) {
    this.group.name = 'donghua_bamboo_groves';
    this.culmGeo = new THREE.CylinderGeometry(0.11, 0.16, 9.5, 6);
    this.culmGeo.translate(0, 4.75, 0);

    this.leafGeo = new THREE.ConeGeometry(1.55, 3.8, 6);
    this.leafGeo.scale(1.15, 0.82, 1.15);
    this.leafGeo.translate(0, 9.1, 0);
  }

  /** Deterministically scatters lush bamboo groves framing the village, bridge, and sect approach. */
  generate(
    seeds: WorldSeedStreams,
    terrain: TerrainGenerator,
    seaLevel: number,
    isBlocked?: (wx: number, wz: number) => boolean
  ): void {
    this.clear();

    const rng = seeds.createStream('vegetation').fork('bamboo_groves');
    const groveCenters: ReadonlyArray<readonly [number, number, number]> = [
      [-34, 14, 18],
      [42, -26, 20],
      [54, -46, 16],
      [-32, -28, 16]
    ];

    const positions: Array<{ x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number }> = [];
    for (const [cx, cz, radius] of groveCenters) {
      const count = 42;
      for (let i = 0; i < count; i++) {
        const a = rng.next() * Math.PI * 2;
        const r = Math.sqrt(rng.next()) * radius;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        if (isBlocked?.(x, z)) continue;

        const y = terrain.sampleHeight(x, z);
        if (y < seaLevel + 0.4) continue;

        positions.push({
          x,
          y: y - 0.15,
          z,
          s: rng.range(0.75, 1.45),
          rx: rng.range(-0.08, 0.08),
          ry: rng.next() * Math.PI * 2,
          rz: rng.range(-0.08, 0.08)
        });
      }
    }

    if (positions.length === 0) return;

    this.culmMesh = new THREE.InstancedMesh(this.culmGeo, this.mats.bambooCulm, positions.length);
    this.culmMesh.castShadow = true;
    this.culmMesh.receiveShadow = true;

    this.leafMesh = new THREE.InstancedMesh(this.leafGeo, this.mats.bambooLeaf, positions.length);
    this.leafMesh.castShadow = true;
    this.leafMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(p.s * 0.9, p.s, p.s * 0.9);
      dummy.updateMatrix();
      this.culmMesh.setMatrixAt(i, dummy.matrix);
      this.leafMesh.setMatrixAt(i, dummy.matrix);
    }
    this.culmMesh.instanceMatrix.needsUpdate = true;
    this.leafMesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.culmMesh, this.leafMesh);
  }

  update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
    // Gentle breeze sway across entire grove batch
    this.group.rotation.z = Math.sin(this.elapsed * 0.65) * 0.008;
  }

  clear(): void {
    if (this.culmMesh) {
      this.group.remove(this.culmMesh);
      this.culmMesh.dispose();
      this.culmMesh = undefined;
    }
    if (this.leafMesh) {
      this.group.remove(this.leafMesh);
      this.leafMesh.dispose();
      this.leafMesh = undefined;
    }
  }

  dispose(): void {
    this.clear();
    this.culmGeo.dispose();
    this.leafGeo.dispose();
    this.group.parent?.remove(this.group);
  }
}
