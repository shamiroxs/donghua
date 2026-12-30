import * as THREE from 'three';
import type { ProceduralTextureSet } from '../materials/ProceduralTextures';
import { applyDonghuaEffects, type DonghuaShaderUniforms } from '../materials/ShaderEffects';

/**
 * Shared terrain material wrapper owning reusable GPU resources.
 * Upgrades vertex-colored terrain with procedural normal/roughness/AO maps,
 * world-space exponential height fog, and optional CSM shadow integration.
 */
export class TerrainMaterial {
  readonly material: THREE.MeshStandardMaterial;
  private readonly ownsDetailMap: boolean;
  private readonly detailMap?: THREE.CanvasTexture;

  constructor(
    wireframe = false,
    detailSet?: ProceduralTextureSet | null,
    sharedUniforms?: DonghuaShaderUniforms
  ) {
    if (detailSet) {
      this.ownsDetailMap = false;
      this.detailMap = detailSet.map;
      this.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        wireframe,
        map: detailSet.map,
        normalMap: detailSet.normalMap ?? null,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: detailSet.roughnessMap ?? null,
        aoMap: detailSet.aoMap ?? null,
        aoMapIntensity: 0.55
      });
    } else {
      this.ownsDetailMap = true;
      this.detailMap = createFallbackMicroGrain();
      this.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02,
        wireframe,
        map: this.detailMap ?? null
      });
    }

    if (sharedUniforms) {
      applyDonghuaEffects(this.material, sharedUniforms, {
        heightFog: true,
        fresnelRim: true
      });
    }
  }

  /** Toggles wireframe rendering without recreating terrain meshes. */
  setWireframe(wireframe: boolean): void {
    this.material.wireframe = wireframe;
    this.material.needsUpdate = true;
  }

  /** Disposes owned material and fallback procedural detail texture. */
  dispose(): void {
    if (this.ownsDetailMap) {
      this.detailMap?.dispose();
    }
    this.material.dispose();
  }
}

function createFallbackMicroGrain(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return undefined;

  const image = ctx.createImageData(size, size);
  const data = image.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      const grain = 228 + ((h >>> 24) & 27);
      const idx = (y * size + x) * 4;
      data[idx] = grain;
      data[idx + 1] = grain;
      data[idx + 2] = grain;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 8);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
