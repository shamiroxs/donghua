import * as THREE from 'three';

/**
 * Generates a subtle tileable micro-grain procedural `CanvasTexture`
 * when running in a browser environment. Returns `undefined` in headless tests.
 */
function createMicroGrainTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') {
    return undefined;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return undefined;
  }

  const image = ctx.createImageData(size, size);
  const data = image.data;

  // Deterministic integer hash for grain (no Math.random)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      const grain = 228 + ((h >>> 24) & 27); // subtle [228..255] modulation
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

/**
 * Shared terrain material wrapper owning reusable GPU resources.
 * Uses vertex colors driven by the biome system so all chunks share one material.
 */
export class TerrainMaterial {
  readonly material: THREE.MeshStandardMaterial;
  private readonly detailMap?: THREE.CanvasTexture;

  constructor(wireframe = false) {
    this.detailMap = createMicroGrainTexture();
    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      wireframe,
      map: this.detailMap ?? null
    });
  }

  /** Toggles wireframe rendering without recreating terrain meshes. */
  setWireframe(wireframe: boolean): void {
    this.material.wireframe = wireframe;
    this.material.needsUpdate = true;
  }

  /** Disposes owned material and procedural detail texture. */
  dispose(): void {
    this.detailMap?.dispose();
    this.material.dispose();
  }
}
