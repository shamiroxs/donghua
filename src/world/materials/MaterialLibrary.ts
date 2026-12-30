import * as THREE from 'three';
import { ProceduralTextureBank } from './ProceduralTextures';
import { applyDonghuaEffects, type DonghuaShaderUniforms } from './ShaderEffects';

/**
 * Shared PBR material library for Donghua architecture, bamboo, props, lanterns,
 * magical/qi rune accents, and terrain accents.
 */
export class MaterialLibrary {
  readonly textures: ProceduralTextureBank;

  readonly wood: THREE.MeshStandardMaterial;
  readonly darkWood: THREE.MeshStandardMaterial;
  readonly crimsonWood: THREE.MeshStandardMaterial;
  readonly plaster: THREE.MeshStandardMaterial;
  readonly roofTile: THREE.MeshStandardMaterial;
  readonly imperialTile: THREE.MeshStandardMaterial;
  readonly stone: THREE.MeshStandardMaterial;
  readonly marble: THREE.MeshStandardMaterial;
  readonly bronze: THREE.MeshStandardMaterial;
  readonly jade: THREE.MeshPhysicalMaterial;
  readonly lanternRed: THREE.MeshStandardMaterial;
  readonly lanternAmber: THREE.MeshStandardMaterial;
  readonly bambooCulm: THREE.MeshStandardMaterial;
  readonly bambooLeaf: THREE.MeshStandardMaterial;
  readonly silkBanner: THREE.MeshStandardMaterial;
  readonly runeGlow: THREE.MeshStandardMaterial;
  readonly fireGlow: THREE.MeshBasicMaterial;
  readonly magma: THREE.MeshStandardMaterial;
  readonly soilDirt: THREE.MeshStandardMaterial;
  readonly paperWindow: THREE.MeshStandardMaterial;
  readonly hanfuOuter: THREE.MeshStandardMaterial;
  readonly hanfuInner: THREE.MeshStandardMaterial;
  readonly silkSash: THREE.MeshStandardMaterial;
  readonly strawHat: THREE.MeshStandardMaterial;

  readonly allMaterials: THREE.Material[] = [];

  constructor(sharedUniforms: DonghuaShaderUniforms, seed = 1337) {
    this.textures = new ProceduralTextureBank(seed);
    const t = this.textures;

    const reg = <T extends THREE.Material>(m: T): T => {
      this.allMaterials.push(m);
      return m;
    };

    this.wood = reg(new THREE.MeshStandardMaterial({
      color: 0x8f6342,
      roughness: 0.85,
      metalness: 0.04,
      map: t.wood?.map ?? null,
      normalMap: t.wood?.normalMap ?? null,
      roughnessMap: t.wood?.roughnessMap ?? null,
      aoMap: t.wood?.aoMap ?? null,
      aoMapIntensity: 0.65
    }));

    this.darkWood = reg(new THREE.MeshStandardMaterial({
      color: 0x4b3324,
      roughness: 0.82,
      metalness: 0.06,
      map: t.wood?.map ?? null,
      normalMap: t.wood?.normalMap ?? null,
      roughnessMap: t.wood?.roughnessMap ?? null
    }));

    this.crimsonWood = reg(new THREE.MeshStandardMaterial({
      color: 0x8f2822,
      roughness: 0.58,
      metalness: 0.08,
      normalMap: t.wood?.normalMap ?? null
    }));

    this.plaster = reg(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      map: t.plaster?.map ?? null,
      normalMap: t.plaster?.normalMap ?? null,
      roughnessMap: t.plaster?.roughnessMap ?? null,
      aoMap: t.plaster?.aoMap ?? null,
      aoMapIntensity: 0.55
    }));

    this.roofTile = reg(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.52,
      metalness: 0.14,
      side: THREE.DoubleSide,
      map: t.roofTile?.map ?? null,
      normalMap: t.roofTile?.normalMap ?? null,
      roughnessMap: t.roofTile?.roughnessMap ?? null,
      aoMap: t.roofTile?.aoMap ?? null,
      aoMapIntensity: 0.7
    }));

    this.imperialTile = reg(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.28,
      side: THREE.DoubleSide,
      map: t.imperialTile?.map ?? null,
      normalMap: t.imperialTile?.normalMap ?? null,
      roughnessMap: t.imperialTile?.roughnessMap ?? null
    }));

    this.stone = reg(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.04,
      map: t.stone?.map ?? null,
      normalMap: t.stone?.normalMap ?? null,
      roughnessMap: t.stone?.roughnessMap ?? null,
      aoMap: t.stone?.aoMap ?? null,
      aoMapIntensity: 0.75
    }));

    this.marble = reg(new THREE.MeshStandardMaterial({
      color: 0xe6e4dc,
      roughness: 0.38,
      metalness: 0.08,
      normalMap: t.stone?.normalMap ?? null,
      normalScale: new THREE.Vector2(0.25, 0.25)
    }));

    this.bronze = reg(new THREE.MeshStandardMaterial({
      color: 0x9b7a44,
      roughness: 0.38,
      metalness: 0.78
    }));

    this.jade = reg(new THREE.MeshPhysicalMaterial({
      color: 0x3ecaa8,
      emissive: 0x13594b,
      emissiveIntensity: 0.75,
      roughness: 0.16,
      metalness: 0.05,
      transmission: 0.35,
      thickness: 0.8
    }));

    this.lanternRed = reg(new THREE.MeshStandardMaterial({
      color: 0xd9382c,
      emissive: 0xff6230,
      emissiveIntensity: 1.55,
      roughness: 0.65,
      map: t.lanternRed?.map ?? null,
      emissiveMap: t.lanternRed?.emissiveMap ?? null
    }));

    this.lanternAmber = reg(new THREE.MeshStandardMaterial({
      color: 0xf0a63a,
      emissive: 0xffbf52,
      emissiveIntensity: 1.6,
      roughness: 0.62,
      map: t.lanternAmber?.map ?? null,
      emissiveMap: t.lanternAmber?.emissiveMap ?? null
    }));

    this.bambooCulm = reg(new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.05,
      map: t.bambooCulm?.map ?? null,
      normalMap: t.bambooCulm?.normalMap ?? null
    }));

    this.bambooLeaf = reg(new THREE.MeshStandardMaterial({
      color: 0x5c8f43,
      roughness: 0.76,
      metalness: 0.0,
      side: THREE.DoubleSide
    }));

    this.silkBanner = reg(new THREE.MeshStandardMaterial({
      color: 0xb8332c,
      roughness: 0.62,
      metalness: 0.08,
      side: THREE.DoubleSide
    }));

    this.runeGlow = reg(new THREE.MeshStandardMaterial({
      color: 0x58e3c5,
      emissive: 0x4ef5d6,
      emissiveIntensity: 1.8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      map: t.jadeRune?.map ?? null,
      emissiveMap: t.jadeRune?.emissiveMap ?? null
    }));

    this.fireGlow = reg(new THREE.MeshBasicMaterial({
      color: 0xff9b38
    }));

    this.magma = reg(new THREE.MeshStandardMaterial({
      color: 0x3b180e,
      emissive: 0xff5a1f,
      emissiveIntensity: 2.2,
      roughness: 0.65
    }));

    this.soilDirt = reg(new THREE.MeshStandardMaterial({
      color: 0x7c684f,
      roughness: 0.96,
      metalness: 0.0
    }));

    this.paperWindow = reg(new THREE.MeshStandardMaterial({
      color: 0xf6e6c4,
      emissive: 0xffb357,
      emissiveIntensity: 0.75,
      roughness: 0.82
    }));

    // Player cultivator costume PBR materials (with Fresnel rim highlight)
    this.hanfuOuter = reg(new THREE.MeshStandardMaterial({
      color: 0xeef2f6,
      roughness: 0.68,
      metalness: 0.04,
      side: THREE.DoubleSide
    }));

    this.hanfuInner = reg(new THREE.MeshStandardMaterial({
      color: 0x264b5c,
      roughness: 0.62,
      metalness: 0.08
    }));

    this.silkSash = reg(new THREE.MeshStandardMaterial({
      color: 0x3ecaa8,
      emissive: 0x0b352c,
      emissiveIntensity: 0.3,
      roughness: 0.45,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    }));

    this.strawHat = reg(new THREE.MeshStandardMaterial({
      color: 0xc29e62,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.DoubleSide
    }));

    // Apply GLSL atmospheric height fog, Fresnel rim, and subsurface scattering
    for (const m of [this.wood, this.darkWood, this.crimsonWood, this.plaster, this.stone, this.marble]) {
      applyDonghuaEffects(m, sharedUniforms, { heightFog: true });
    }
    for (const m of [this.roofTile, this.imperialTile, this.bronze, this.jade]) {
      applyDonghuaEffects(m, sharedUniforms, { heightFog: true, fresnelRim: true });
    }
    applyDonghuaEffects(this.bambooLeaf, sharedUniforms, {
      heightFog: true,
      subsurface: true,
      subsurfaceColor: 0x9ce260,
      subsurfaceStrength: 0.65
    });
    applyDonghuaEffects(this.bambooCulm, sharedUniforms, {
      heightFog: true,
      subsurface: true,
      subsurfaceColor: 0x95cc66,
      subsurfaceStrength: 0.25
    });
    applyDonghuaEffects(this.lanternRed, sharedUniforms, {
      heightFog: true,
      subsurface: true,
      subsurfaceColor: 0xff6e3b,
      subsurfaceStrength: 0.55
    });
    applyDonghuaEffects(this.lanternAmber, sharedUniforms, {
      heightFog: true,
      subsurface: true,
      subsurfaceColor: 0xffcf6a,
      subsurfaceStrength: 0.55
    });
    applyDonghuaEffects(this.silkBanner, sharedUniforms, {
      heightFog: true,
      fresnelRim: true,
      subsurface: true,
      subsurfaceColor: 0xff6e54,
      subsurfaceStrength: 0.45
    });
    for (const m of [this.hanfuOuter, this.hanfuInner, this.silkSash, this.strawHat]) {
      applyDonghuaEffects(m, sharedUniforms, { heightFog: true, fresnelRim: true });
    }
  }

  /** Adjusts emissive lantern & window glow intensity when switching lighting moods. */
  setMoodLanternIntensity(multiplier: number): void {
    this.lanternRed.emissiveIntensity = 1.4 * multiplier;
    this.lanternAmber.emissiveIntensity = 1.45 * multiplier;
    this.paperWindow.emissiveIntensity = 0.65 * multiplier;
    this.runeGlow.emissiveIntensity = 1.25 * multiplier;
  }

  /** Passes all materials through Three.js Cascaded Shadow Maps (CSM) setup. */
  registerWithCSM(setup: (material: THREE.Material) => void): void {
    for (const m of this.allMaterials) {
      if (m instanceof THREE.MeshStandardMaterial) {
        setup(m);
      }
    }
  }

  dispose(): void {
    for (const m of this.allMaterials) {
      m.dispose();
    }
    this.allMaterials.length = 0;
    this.textures.dispose();
  }
}
