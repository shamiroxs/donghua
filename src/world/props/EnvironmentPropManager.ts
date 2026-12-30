import * as THREE from 'three';
import type { AssetManager } from '../../core/AssetManager';
import type { ChunkPropData, PropPlacementItem } from './PropPlacement';

/**
 * Renders chunk environmental props using shared placeholder geometries and
 * materials, while staying ready for glTF asset substitution via `AssetManager`.
 */
export class EnvironmentPropManager {
  private readonly rockGeo: THREE.DodecahedronGeometry;
  private readonly pillarGeo: THREE.CylinderGeometry;
  private readonly plinthGeo: THREE.BoxGeometry;
  private readonly roofGeo: THREE.ConeGeometry;
  private readonly jadeOrbGeo: THREE.OctahedronGeometry;

  private readonly rockMat: THREE.MeshStandardMaterial;
  private readonly stoneMat: THREE.MeshStandardMaterial;
  private readonly roofMat: THREE.MeshStandardMaterial;
  private readonly jadeMat: THREE.MeshStandardMaterial;

  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();

  constructor(private readonly assetManager?: AssetManager) {
    this.rockGeo = new THREE.DodecahedronGeometry(0.9, 0);
    this.rockGeo.scale(1.2, 0.78, 1.0);

    this.pillarGeo = new THREE.CylinderGeometry(0.36, 0.44, 4.4, 8);
    this.pillarGeo.translate(0, 2.2, 0);

    this.plinthGeo = new THREE.BoxGeometry(2.6, 0.5, 2.6);
    this.plinthGeo.translate(0, 0.25, 0);

    this.roofGeo = new THREE.ConeGeometry(2.7, 1.65, 4);
    this.roofGeo.rotateY(Math.PI / 4);
    this.roofGeo.translate(0, 4.5, 0);

    this.jadeOrbGeo = new THREE.OctahedronGeometry(0.45, 0);
    this.jadeOrbGeo.translate(0, 2.55, 0);

    this.rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.04
    });

    this.stoneMat = new THREE.MeshStandardMaterial({
      color: 0xbcb9b0,
      roughness: 0.88,
      metalness: 0.05
    });

    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0x3b4e5a,
      roughness: 0.72,
      metalness: 0.12
    });

    this.jadeMat = new THREE.MeshStandardMaterial({
      color: 0x4fd1b5,
      emissive: 0x164e44,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.2
    });
  }

  getAssetManager(): AssetManager | undefined {
    return this.assetManager;
  }

  /**
   * Builds a chunk prop group containing instanced rocks and placeholder landmarks.
   * Returns a cleanup hook disposing only per-chunk instanced buffers.
   */
  buildChunkGroup(data: ChunkPropData): { group: THREE.Group; dispose: () => void } {
    const group = new THREE.Group();
    group.name = 'chunk_props';
    const instanced: THREE.InstancedMesh[] = [];

    if (data.rocks.length > 0) {
      const rockMesh = new THREE.InstancedMesh(
        this.rockGeo,
        this.rockMat,
        data.rocks.length
      );
      rockMesh.name = 'props_rocks';
      rockMesh.castShadow = true;
      rockMesh.receiveShadow = true;

      for (let i = 0; i < data.rocks.length; i++) {
        const item = data.rocks[i];
        this.dummy.position.set(item.position.x, item.position.y, item.position.z);
        this.dummy.rotation.set(
          (i % 5) * 0.12,
          item.rotationY,
          ((i * 3) % 7) * 0.08
        );
        this.dummy.scale.setScalar(item.scale);
        this.dummy.updateMatrix();
        rockMesh.setMatrixAt(i, this.dummy.matrix);

        this.color.setHex(item.tint);
        rockMesh.setColorAt(i, this.color);
      }

      rockMesh.instanceMatrix.needsUpdate = true;
      if (rockMesh.instanceColor) {
        rockMesh.instanceColor.needsUpdate = true;
      }
      rockMesh.computeBoundingSphere();

      group.add(rockMesh);
      instanced.push(rockMesh);
    }

    for (const landmark of data.landmarks) {
      const node = this.createPlaceholderLandmark(landmark);
      group.add(node);
    }

    return {
      group,
      dispose: () => {
        for (const mesh of instanced) {
          mesh.dispose();
        }
        group.clear();
      }
    };
  }

  private createPlaceholderLandmark(item: PropPlacementItem): THREE.Group {
    const g = new THREE.Group();
    g.name = `prop_${item.kind}`;
    g.position.set(item.position.x, item.position.y, item.position.z);
    g.rotation.y = item.rotationY;
    g.scale.setScalar(item.scale);

    if (item.kind === 'pillar') {
      const pillar = new THREE.Mesh(this.pillarGeo, this.stoneMat);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      g.add(pillar);
    } else if (item.kind === 'ruin') {
      const plinth = new THREE.Mesh(this.plinthGeo, this.stoneMat);
      plinth.receiveShadow = true;
      g.add(plinth);
      const offsets: ReadonlyArray<readonly [number, number, number]> = [
        [-0.9, -0.9, 1.0],
        [0.9, -0.9, 0.7],
        [-0.9, 0.9, 0.55]
      ];
      for (const [ox, oz, heightScale] of offsets) {
        const p = new THREE.Mesh(this.pillarGeo, this.stoneMat);
        p.position.set(ox, 0.35, oz);
        p.scale.set(0.65, heightScale, 0.65);
        p.castShadow = true;
        p.receiveShadow = true;
        g.add(p);
      }
    } else {
      // Donghua spirit shrine placeholder with slate roof and glowing jade spirit stone
      const plinth = new THREE.Mesh(this.plinthGeo, this.stoneMat);
      plinth.receiveShadow = true;
      g.add(plinth);

      for (const [ox, oz] of [
        [-0.95, -0.95],
        [0.95, -0.95],
        [-0.95, 0.95],
        [0.95, 0.95]
      ] as const) {
        const col = new THREE.Mesh(this.pillarGeo, this.stoneMat);
        col.position.set(ox, 0.4, oz);
        col.scale.set(0.42, 0.85, 0.42);
        col.castShadow = true;
        col.receiveShadow = true;
        g.add(col);
      }

      const roof = new THREE.Mesh(this.roofGeo, this.roofMat);
      roof.castShadow = true;
      roof.receiveShadow = true;
      g.add(roof);

      const orb = new THREE.Mesh(this.jadeOrbGeo, this.jadeMat);
      g.add(orb);
    }

    return g;
  }

  /** Releases all shared prop placeholder geometries and materials. */
  dispose(): void {
    this.rockGeo.dispose();
    this.pillarGeo.dispose();
    this.plinthGeo.dispose();
    this.roofGeo.dispose();
    this.jadeOrbGeo.dispose();

    this.rockMat.dispose();
    this.stoneMat.dispose();
    this.roofMat.dispose();
    this.jadeMat.dispose();
  }
}
