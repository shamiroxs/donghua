import * as THREE from 'three';
import { fbm2D, gradientNoise2D } from '../terrain/HeightmapGenerator';
import { clamp } from '../WorldCoordinates';

/** Paired procedural PBR texture set generated deterministically via Canvas2D. */
export interface ProceduralTextureSet {
  readonly map: THREE.CanvasTexture;
  readonly normalMap?: THREE.CanvasTexture;
  readonly roughnessMap?: THREE.CanvasTexture;
  readonly aoMap?: THREE.CanvasTexture;
  readonly emissiveMap?: THREE.CanvasTexture;
  dispose(): void;
}

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Computes a tileable Sobel tangent-space normal map from a scalar height field `[0..1]`. */
function buildNormalCanvas(height: Float32Array, size: number, strength: number): HTMLCanvasElement | null {
  const target = makeCanvas(size);
  if (!target) return null;
  const img = target.ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y - 1);
      const hU = sample(x, y + 1);

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  target.ctx.putImageData(img, 0, 0);
  return target.canvas;
}

function buildGrayscaleCanvas(values: Float32Array, size: number): HTMLCanvasElement | null {
  const target = makeCanvas(size);
  if (!target) return null;
  const img = target.ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(clamp(values[i], 0, 1) * 255);
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
  target.ctx.putImageData(img, 0, 0);
  return target.canvas;
}

function wrapSet(
  map: THREE.CanvasTexture,
  normalMap?: THREE.CanvasTexture,
  roughnessMap?: THREE.CanvasTexture,
  aoMap?: THREE.CanvasTexture,
  emissiveMap?: THREE.CanvasTexture
): ProceduralTextureSet {
  if (aoMap) {
    aoMap.channel = 0;
  }
  return {
    map,
    normalMap,
    roughnessMap,
    aoMap,
    emissiveMap,
    dispose() {
      map.dispose();
      normalMap?.dispose();
      roughnessMap?.dispose();
      aoMap?.dispose();
      emissiveMap?.dispose();
    }
  };
}

/**
 * Collection of deterministic procedural PBR texture sets for the Donghua world.
 * Returns `null` safely in headless Node/Vitest environments.
 */
export class ProceduralTextureBank {
  readonly wood: ProceduralTextureSet | null;
  readonly roofTile: ProceduralTextureSet | null;
  readonly imperialTile: ProceduralTextureSet | null;
  readonly plaster: ProceduralTextureSet | null;
  readonly stone: ProceduralTextureSet | null;
  readonly bambooCulm: ProceduralTextureSet | null;
  readonly lanternRed: ProceduralTextureSet | null;
  readonly lanternAmber: ProceduralTextureSet | null;
  readonly jadeRune: ProceduralTextureSet | null;
  readonly terrainDetail: ProceduralTextureSet | null;
  readonly softParticle: THREE.CanvasTexture | null;
  readonly caustics: THREE.CanvasTexture | null;

  constructor(seed = 1337) {
    this.wood = this.createWood(seed ^ 0x101);
    this.roofTile = this.createRoofTiles(seed ^ 0x202, [50, 61, 68], [76, 92, 62]);
    this.imperialTile = this.createRoofTiles(seed ^ 0x303, [154, 114, 42], [116, 102, 50]);
    this.plaster = this.createPlaster(seed ^ 0x404);
    this.stone = this.createStone(seed ^ 0x505);
    this.bambooCulm = this.createBambooCulm(seed ^ 0x606);
    this.lanternRed = this.createLantern(0xb8241e, 0xff8042);
    this.lanternAmber = this.createLantern(0xd68924, 0xffd27a);
    this.jadeRune = this.createJadeRune(seed ^ 0x707);
    this.terrainDetail = this.createTerrainDetail(seed ^ 0x808);
    this.softParticle = this.createSoftParticle();
    this.caustics = this.createCausticsTexture();
  }

  private createWood(seed: number): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);
    const ao = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const warp = fbm2D(seed, x * 0.08, y * 0.02, 3, 1, 0.5, 2.0) * 6;
        const ring = Math.sin((x + warp) * 0.65) * 0.5 + 0.5;
        const fiber = gradientNoise2D(seed + 19, x * 0.65, y * 0.09) * 0.5 + 0.5;
        const plank = x % 32 < 2 ? 0.2 : 1.0;

        const h = clamp((ring * 0.55 + fiber * 0.45) * plank, 0, 1);
        const i = y * size + x;
        height[i] = h;
        rough[i] = clamp(0.68 + (1 - h) * 0.25, 0.5, 0.96);
        ao[i] = clamp(0.5 + h * 0.5, 0.35, 1);

        const weather = clamp(y / size, 0, 1);
        const stain = weather > 0.72 ? (weather - 0.72) * 0.65 : 0;
        const base = (0.62 + h * 0.38) * (1 - stain * 0.35);

        const idx = i * 4;
        img.data[idx] = Math.round(92 * base);
        img.data[idx + 1] = Math.round(62 * base);
        img.data[idx + 2] = Math.round(42 * base);
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 2.8);
    const roughCanvas = buildGrayscaleCanvas(rough, size);
    const aoCanvas = buildGrayscaleCanvas(ao, size);

    return wrapSet(
      toTexture(albedo.canvas, 2, 2, true),
      normalCanvas ? toTexture(normalCanvas, 2, 2, false) : undefined,
      roughCanvas ? toTexture(roughCanvas, 2, 2, false) : undefined,
      aoCanvas ? toTexture(aoCanvas, 2, 2, false) : undefined
    );
  }

  private createRoofTiles(
    seed: number,
    baseRgb: readonly [number, number, number],
    mossRgb: readonly [number, number, number]
  ): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);
    const ao = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Curved clay cylinder tile ribs along X, staggered overlapping rows along Y
        const rib = Math.abs(Math.sin((x / 16) * Math.PI));
        const rowT = (y % 24) / 24;
        const overlap = rowT < 0.14 ? rowT / 0.14 : 1.0 - (rowT - 0.14) * 0.22;
        const glazeNoise = fbm2D(seed, x * 0.08, y * 0.08, 3, 1, 0.5, 2.0) * 0.5 + 0.5;
        const mossNoise = fbm2D(seed + 77, x * 0.09, y * 0.09, 3, 1, 0.5, 2.0);
        const crevice = (1 - rib) * 0.65 + (rowT < 0.22 ? 0.45 : 0);
        const moss = clamp((crevice + mossNoise * 0.55 - 0.58) * 2.4, 0, 1);

        const h = clamp(rib * overlap, 0, 1);
        const i = y * size + x;
        height[i] = h;
        rough[i] = clamp(0.32 + moss * 0.6 + (1 - glazeNoise) * 0.2, 0.25, 0.96);
        ao[i] = clamp(0.38 + h * 0.62, 0.28, 1);

        const shade = 0.72 + h * 0.34 + (glazeNoise - 0.5) * 0.16;
        const idx = i * 4;
        img.data[idx] = Math.round(clamp(baseRgb[0] * shade * (1 - moss) + mossRgb[0] * moss, 0, 255));
        img.data[idx + 1] = Math.round(clamp(baseRgb[1] * shade * (1 - moss) + mossRgb[1] * moss, 0, 255));
        img.data[idx + 2] = Math.round(clamp(baseRgb[2] * shade * (1 - moss) + mossRgb[2] * moss, 0, 255));
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 4.2);
    const roughCanvas = buildGrayscaleCanvas(rough, size);
    const aoCanvas = buildGrayscaleCanvas(ao, size);

    return wrapSet(
      toTexture(albedo.canvas, 3, 2, true),
      normalCanvas ? toTexture(normalCanvas, 3, 2, false) : undefined,
      roughCanvas ? toTexture(roughCanvas, 3, 2, false) : undefined,
      aoCanvas ? toTexture(aoCanvas, 3, 2, false) : undefined
    );
  }

  private createPlaster(seed: number): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);
    const ao = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm2D(seed, x * 0.06, y * 0.06, 4, 1, 0.5, 2.0);
        const chipped = n < -0.28 ? 0.35 : 1.0;
        const baseY = y / size;
        // Water stains & dampness near bottom of plaster wall
        const waterStain = clamp((baseY - 0.58) * 2.2 + n * 0.45, 0, 1);

        const h = clamp(0.65 + n * 0.25 - (chipped < 1 ? 0.3 : 0), 0, 1);
        const i = y * size + x;
        height[i] = h;
        rough[i] = clamp(0.78 + (1 - chipped) * 0.18, 0.65, 0.98);
        ao[i] = clamp(0.68 + h * 0.32 - waterStain * 0.18, 0.4, 1);

        const rBase = chipped < 1 ? 148 : 226;
        const gBase = chipped < 1 ? 136 : 216;
        const bBase = chipped < 1 ? 118 : 194;
        const stainMix = waterStain * 0.42;

        const idx = i * 4;
        img.data[idx] = Math.round((rBase * (1 - stainMix) + 86 * stainMix) * (0.9 + n * 0.1));
        img.data[idx + 1] = Math.round((gBase * (1 - stainMix) + 90 * stainMix) * (0.9 + n * 0.1));
        img.data[idx + 2] = Math.round((bBase * (1 - stainMix) + 74 * stainMix) * (0.9 + n * 0.1));
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 2.4);
    const roughCanvas = buildGrayscaleCanvas(rough, size);
    const aoCanvas = buildGrayscaleCanvas(ao, size);

    return wrapSet(
      toTexture(albedo.canvas, 1, 1, true),
      normalCanvas ? toTexture(normalCanvas, 1, 1, false) : undefined,
      roughCanvas ? toTexture(roughCanvas, 1, 1, false) : undefined,
      aoCanvas ? toTexture(aoCanvas, 1, 1, false) : undefined
    );
  }

  private createStone(seed: number): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);
    const ao = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const row = Math.floor(y / 32);
        const offsetX = (x + (row % 2) * 32) % 64;
        const offsetY = y % 32;
        const joint = offsetX < 3 || offsetY < 3 ? 0.15 : 1.0;

        const n = fbm2D(seed, x * 0.1, y * 0.1, 4, 1, 0.5, 2.1);
        const mossN = fbm2D(seed + 51, x * 0.08, y * 0.08, 3, 1, 0.5, 2.0);
        const moss = joint < 1 ? clamp(0.4 + mossN * 0.8, 0, 0.9) : clamp((mossN - 0.35) * 2, 0, 0.45);

        const h = clamp((0.55 + n * 0.25) * joint, 0, 1);
        const i = y * size + x;
        height[i] = h;
        rough[i] = clamp(0.75 + moss * 0.2 + (1 - h) * 0.1, 0.6, 0.98);
        ao[i] = clamp(0.4 + h * 0.6, 0.25, 1);

        const tone = 132 + n * 34;
        const sr = tone * (joint < 1 ? 0.55 : 1);
        const sg = (tone + 2) * (joint < 1 ? 0.55 : 1);
        const sb = (tone + 4) * (joint < 1 ? 0.55 : 1);

        const idx = i * 4;
        img.data[idx] = Math.round(clamp(sr * (1 - moss) + 76 * moss, 0, 255));
        img.data[idx + 1] = Math.round(clamp(sg * (1 - moss) + 96 * moss, 0, 255));
        img.data[idx + 2] = Math.round(clamp(sb * (1 - moss) + 64 * moss, 0, 255));
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 3.6);
    const roughCanvas = buildGrayscaleCanvas(rough, size);
    const aoCanvas = buildGrayscaleCanvas(ao, size);

    return wrapSet(
      toTexture(albedo.canvas, 2, 2, true),
      normalCanvas ? toTexture(normalCanvas, 2, 2, false) : undefined,
      roughCanvas ? toTexture(roughCanvas, 2, 2, false) : undefined,
      aoCanvas ? toTexture(aoCanvas, 2, 2, false) : undefined
    );
  }

  private createBambooCulm(seed: number): ProceduralTextureSet | null {
    const size = 64;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const node = Math.abs((y % 16) - 8) < 1.2 ? 1.0 : 0.0;
      for (let x = 0; x < size; x++) {
        const streak = gradientNoise2D(seed, x * 0.45, y * 0.06) * 0.12;
        const h = clamp(0.55 + node * 0.35 + streak, 0, 1);
        height[y * size + x] = h;

        const idx = (y * size + x) * 4;
        const r = node > 0 ? 132 : 84;
        const g = node > 0 ? 152 : 128;
        const b = node > 0 ? 74 : 58;
        img.data[idx] = Math.round(clamp(r + streak * 60, 0, 255));
        img.data[idx + 1] = Math.round(clamp(g + streak * 70, 0, 255));
        img.data[idx + 2] = Math.round(clamp(b + streak * 40, 0, 255));
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 3.0);
    return wrapSet(
      toTexture(albedo.canvas, 1, 3, true),
      normalCanvas ? toTexture(normalCanvas, 1, 3, false) : undefined
    );
  }

  private createLantern(baseHex: number, glowHex: number): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    const emissive = makeCanvas(size);
    if (!albedo || !emissive) return null;

    const baseColor = new THREE.Color(baseHex);
    const glowColor = new THREE.Color(glowHex);

    albedo.ctx.fillStyle = `#${baseColor.getHexString()}`;
    albedo.ctx.fillRect(0, 0, size, size);

    emissive.ctx.fillStyle = `#${glowColor.getHexString()}`;
    emissive.ctx.fillRect(0, 0, size, size);

    // Subtle vertical gradient (brighter warm core)
    const grad = emissive.ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, 'rgba(0,0,0,0.55)');
    grad.addColorStop(0.5, 'rgba(255,245,200,0.35)');
    grad.addColorStop(1, 'rgba(0,0,0,0.55)');
    emissive.ctx.fillStyle = grad;
    emissive.ctx.fillRect(0, 0, size, size);

    // Bamboo rib bands
    albedo.ctx.strokeStyle = 'rgba(40,12,8,0.45)';
    albedo.ctx.lineWidth = 2;
    emissive.ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    emissive.ctx.lineWidth = 2;
    for (let x = 16; x < size; x += 24) {
      albedo.ctx.beginPath();
      albedo.ctx.moveTo(x, 0);
      albedo.ctx.lineTo(x, size);
      albedo.ctx.stroke();

      emissive.ctx.beginPath();
      emissive.ctx.moveTo(x, 0);
      emissive.ctx.lineTo(x, size);
      emissive.ctx.stroke();
    }

    // Stylized painted calligraphy brush strokes
    const drawGlyph = (ctx: CanvasRenderingContext2D, cx: number, cy: number): void => {
      ctx.save();
      ctx.strokeStyle = 'rgba(28,12,8,0.85)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 16);
      ctx.lineTo(cx + 12, cy - 16);
      ctx.moveTo(cx, cy - 22);
      ctx.lineTo(cx, cy + 18);
      ctx.moveTo(cx - 9, cy - 2);
      ctx.lineTo(cx + 9, cy - 2);
      ctx.moveTo(cx - 10, cy + 12);
      ctx.lineTo(cx + 11, cy + 10);
      ctx.stroke();
      ctx.restore();
    };
    drawGlyph(albedo.ctx, 40, 64);
    drawGlyph(albedo.ctx, 96, 64);
    drawGlyph(emissive.ctx, 40, 64);
    drawGlyph(emissive.ctx, 96, 64);

    return wrapSet(
      toTexture(albedo.canvas, 1, 1, true),
      undefined,
      undefined,
      undefined,
      toTexture(emissive.canvas, 1, 1, true)
    );
  }

  private createJadeRune(seed: number): ProceduralTextureSet | null {
    const size = 256;
    const albedo = makeCanvas(size);
    const emissive = makeCanvas(size);
    if (!albedo || !emissive) return null;

    albedo.ctx.fillStyle = '#1b3e3c';
    albedo.ctx.fillRect(0, 0, size, size);
    emissive.ctx.fillStyle = '#041210';
    emissive.ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const drawRings = (ctx: CanvasRenderingContext2D, stroke: string, lineW: number): void => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      for (const r of [42, 74, 98, 114]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Eight-trigram radial rune spokes
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
        ctx.lineTo(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98);
        ctx.stroke();

        // Small deterministic rune dashes
        const midA = a + 0.19;
        const r = 84 + ((seed + i * 17) % 10);
        ctx.beginPath();
        ctx.arc(cx, cy, r, midA - 0.12, midA + 0.12);
        ctx.stroke();
      }
      // Inner spirit diamond
      ctx.beginPath();
      ctx.moveTo(cx, cy - 30);
      ctx.lineTo(cx + 30, cy);
      ctx.lineTo(cx, cy + 30);
      ctx.lineTo(cx - 30, cy);
      ctx.closePath();
      ctx.stroke();
    };

    drawRings(albedo.ctx, '#58e3c5', 4);
    drawRings(emissive.ctx, '#6fffe0', 5);

    return wrapSet(
      toTexture(albedo.canvas, 1, 1, true),
      undefined,
      undefined,
      undefined,
      toTexture(emissive.canvas, 1, 1, true)
    );
  }

  private createTerrainDetail(seed: number): ProceduralTextureSet | null {
    const size = 128;
    const albedo = makeCanvas(size);
    if (!albedo) return null;
    const img = albedo.ctx.createImageData(size, size);
    const height = new Float32Array(size * size);
    const rough = new Float32Array(size * size);
    const ao = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = fbm2D(seed, x * 0.12, y * 0.12, 4, 1, 0.52, 2.0) * 0.5 + 0.5;
        const i = y * size + x;
        height[i] = n;
        rough[i] = clamp(0.78 + (1 - n) * 0.2, 0.65, 0.98);
        ao[i] = clamp(0.68 + n * 0.32, 0.5, 1.0);

        const g = Math.round(212 + n * 43);
        const idx = i * 4;
        img.data[idx] = g;
        img.data[idx + 1] = g;
        img.data[idx + 2] = g;
        img.data[idx + 3] = 255;
      }
    }
    albedo.ctx.putImageData(img, 0, 0);
    const normalCanvas = buildNormalCanvas(height, size, 2.2);
    const roughCanvas = buildGrayscaleCanvas(rough, size);
    const aoCanvas = buildGrayscaleCanvas(ao, size);

    return wrapSet(
      toTexture(albedo.canvas, 8, 8, true),
      normalCanvas ? toTexture(normalCanvas, 8, 8, false) : undefined,
      roughCanvas ? toTexture(roughCanvas, 8, 8, false) : undefined,
      aoCanvas ? toTexture(aoCanvas, 8, 8, false) : undefined
    );
  }

  private createSoftParticle(): THREE.CanvasTexture | null {
    const size = 64;
    const c = makeCanvas(size);
    if (!c) return null;
    const g = c.ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.ctx.fillStyle = g;
    c.ctx.fillRect(0, 0, size, size);
    return toTexture(c.canvas, 1, 1, true);
  }

  private createCausticsTexture(): THREE.CanvasTexture | null {
    const size = 128;
    const c = makeCanvas(size);
    if (!c) return null;
    const img = c.ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const w1 = Math.sin(u * 3 + Math.sin(v * 2) * 1.4);
        const w2 = Math.sin(v * 4 + Math.cos(u * 3) * 1.2);
        const w3 = Math.cos((u + v) * 2.0 + Math.sin(u * 2 - v * 2));
        const net = clamp(1 - Math.abs(w1 + w2 + w3) * 0.45, 0, 1);
        const val = Math.round(Math.pow(net, 2.4) * 255);
        const idx = (y * size + x) * 4;
        img.data[idx] = val;
        img.data[idx + 1] = val;
        img.data[idx + 2] = val;
        img.data[idx + 3] = 255;
      }
    }
    c.ctx.putImageData(img, 0, 0);
    return toTexture(c.canvas, 1, 1, false);
  }

  dispose(): void {
    this.wood?.dispose();
    this.roofTile?.dispose();
    this.imperialTile?.dispose();
    this.plaster?.dispose();
    this.stone?.dispose();
    this.bambooCulm?.dispose();
    this.lanternRed?.dispose();
    this.lanternAmber?.dispose();
    this.jadeRune?.dispose();
    this.terrainDetail?.dispose();
    this.softParticle?.dispose();
    this.caustics?.dispose();
  }
}
