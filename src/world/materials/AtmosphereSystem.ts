import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import type { DonghuaShaderUniforms } from './ShaderEffects';

/** Supported cinematic Donghua lighting mood presets (cycle with hotkey `L`). */
export type LightingMoodId = 'golden-hour' | 'blue-hour' | 'shanshui' | 'night-qi';

export interface LightingMoodPreset {
  readonly id: LightingMoodId;
  readonly label: string;
  readonly skyTop: number;
  readonly skyHorizon: number;
  readonly fogColor: number;
  readonly fogDensity: number;
  readonly heightFogDensity: number;
  readonly heightFogBase: number;
  readonly heightFogFalloff: number;
  readonly sunColor: number;
  readonly sunIntensity: number;
  readonly sunDirection: readonly [number, number, number];
  readonly hemiSky: number;
  readonly hemiGround: number;
  readonly hemiIntensity: number;
  readonly rimColor: number;
  readonly rimStrength: number;
  readonly lanternMultiplier: number;
  readonly volumetricOpacity: number;
}

export const LIGHTING_MOODS: readonly LightingMoodPreset[] = Object.freeze([
  {
    id: 'golden-hour',
    label: 'Golden Hour',
    skyTop: 0x3f6fa0,
    skyHorizon: 0xf4c38e,
    fogColor: 0xdfc2a2,
    fogDensity: 0.0028,
    heightFogDensity: 0.0044,
    heightFogBase: 4.0,
    heightFogFalloff: 0.055,
    sunColor: 0xffd292,
    sunIntensity: 2.65,
    sunDirection: [-0.62, -0.34, -0.71],
    hemiSky: 0x9ec5ef,
    hemiGround: 0x5c422c,
    hemiIntensity: 1.05,
    rimColor: 0xffd796,
    rimStrength: 0.55,
    lanternMultiplier: 0.85,
    volumetricOpacity: 0.16
  },
  {
    id: 'blue-hour',
    label: 'Blue Hour Lanterns',
    skyTop: 0x101c3d,
    skyHorizon: 0x45608a,
    fogColor: 0x2b3e5e,
    fogDensity: 0.0038,
    heightFogDensity: 0.0055,
    heightFogBase: 6.0,
    heightFogFalloff: 0.045,
    sunColor: 0x90b4f8,
    sunIntensity: 0.95,
    sunDirection: [0.45, -0.28, -0.84],
    hemiSky: 0x4d6b9c,
    hemiGround: 0x1e202c,
    hemiIntensity: 0.82,
    rimColor: 0x90c4ff,
    rimStrength: 0.45,
    lanternMultiplier: 2.45,
    volumetricOpacity: 0.13
  },
  {
    id: 'shanshui',
    label: 'Overcast Shanshui',
    skyTop: 0x8ea3a6,
    skyHorizon: 0xd5ded9,
    fogColor: 0xcbd5cf,
    fogDensity: 0.0046,
    heightFogDensity: 0.0068,
    heightFogBase: 9.0,
    heightFogFalloff: 0.04,
    sunColor: 0xedf2eb,
    sunIntensity: 1.35,
    sunDirection: [-0.35, -0.72, -0.59],
    hemiSky: 0xdce6e0,
    hemiGround: 0x5c665d,
    hemiIntensity: 1.35,
    rimColor: 0xe6f0ea,
    rimStrength: 0.25,
    lanternMultiplier: 1.15,
    volumetricOpacity: 0.24
  },
  {
    id: 'night-qi',
    label: 'Night Qi & Spirit Glow',
    skyTop: 0x070d1e,
    skyHorizon: 0x1a2e47,
    fogColor: 0x122033,
    fogDensity: 0.0042,
    heightFogDensity: 0.0062,
    heightFogBase: 5.5,
    heightFogFalloff: 0.048,
    sunColor: 0x7cb0f0,
    sunIntensity: 0.55,
    sunDirection: [0.5, -0.45, 0.74],
    hemiSky: 0x264466,
    hemiGround: 0x0e141c,
    hemiIntensity: 0.58,
    rimColor: 0x58e3c5,
    rimStrength: 0.58,
    lanternMultiplier: 2.9,
    volumetricOpacity: 0.14
  }
]);

/**
 * Manages Cascaded Shadow Maps (CSM), atmospheric sky dome, volumetric fog mist
 * sheets, valley god-ray light shafts, height fog uniforms, and Donghua moods.
 */
export class AtmosphereSystem {
  readonly group = new THREE.Group();
  readonly hemiLight: THREE.HemisphereLight;
  csm?: CSM;
  private fallbackSun?: THREE.DirectionalLight;

  private readonly skyMat: THREE.ShaderMaterial;
  private readonly skyDome: THREE.Mesh;
  private readonly mistPlanes: THREE.Mesh[] = [];
  private readonly mistMat: THREE.MeshBasicMaterial;
  private readonly rayMat: THREE.MeshBasicMaterial;
  private readonly rayMeshes: THREE.Mesh[] = [];
  private currentMoodIndex = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera | undefined,
    private readonly sharedUniforms: DonghuaShaderUniforms,
    smokeTexture: THREE.Texture | null
  ) {
    this.group.name = 'donghua_atmosphere';

    this.hemiLight = new THREE.HemisphereLight(0x9ec5ef, 0x5c422c, 1.05);
    this.group.add(this.hemiLight);

    // Custom atmospheric Rayleigh + sun halo sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x3f6fa0) },
        uHorizonColor: { value: new THREE.Color(0xf4c38e) },
        uSunDir: this.sharedUniforms.uSunDirection,
        uSunColor: { value: new THREE.Color(0xffdfa8) }
      },
      vertexShader: /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize( position );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uTopColor;
uniform vec3 uHorizonColor;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vDir;
void main() {
  float h = clamp( vDir.y, 0.0, 1.0 );
  vec3 col = mix( uHorizonColor, uTopColor, pow( h, 0.58 ) );
  float sunAmt = max( dot( normalize( vDir ), normalize( uSunDir ) ), 0.0 );
  col += uSunColor * pow( sunAmt, 42.0 ) * 0.65;
  col += uSunColor * pow( sunAmt, 240.0 ) * 1.45;
  gl_FragColor = vec4( col, 1.0 );
}`
    });

    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(520, 24, 16), this.skyMat);
    this.skyDome.name = 'atmosphere_sky_dome';
    this.group.add(this.skyDome);

    // Cascaded Shadow Maps in browser environments (fallback light in headless tests)
    if (typeof document !== 'undefined' && this.camera) {
      this.csm = new CSM({
        camera: this.camera,
        parent: scene,
        cascades: 3,
        maxFar: 260,
        mode: 'practical',
        shadowMapSize: 1024,
        shadowBias: -0.0005,
        lightDirection: new THREE.Vector3(-0.62, -0.34, -0.71).normalize(),
        lightIntensity: 2.65
      });
      this.csm.fade = true;
    } else {
      this.fallbackSun = new THREE.DirectionalLight(0xffd292, 2.5);
      this.fallbackSun.position.set(100, 120, 90);
      this.group.add(this.fallbackSun);
    }

    // Volumetric mist sheets drifting over mountain valleys & water
    this.mistMat = new THREE.MeshBasicMaterial({
      color: 0xf4e4d0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      map: smokeTexture ?? null
    });

    const mistGeo = new THREE.PlaneGeometry(180, 180);
    mistGeo.rotateX(-Math.PI / 2);
    const mistCoords: ReadonlyArray<readonly [number, number, number]> = [
      [-60, 12, -80],
      [75, 16, -40],
      [-20, 8, 65],
      [110, 22, 85],
      [-115, 24, 15],
      [25, 28, -130]
    ];
    for (let i = 0; i < mistCoords.length; i++) {
      const m = new THREE.Mesh(mistGeo, this.mistMat);
      m.position.set(mistCoords[i][0], mistCoords[i][1], mistCoords[i][2]);
      m.userData.baseX = mistCoords[i][0];
      m.userData.phase = i * 1.13;
      m.name = `volumetric_mist_${i}`;
      this.group.add(m);
      this.mistPlanes.push(m);
    }

    // Subtle volumetric sunbeam/god-ray cones drifting above valley landmarks
    this.rayMat = new THREE.MeshBasicMaterial({
      color: 0xffebc2,
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const rayGeo = new THREE.ConeGeometry(28, 120, 14, 1, true);
    const rayCoords: ReadonlyArray<readonly [number, number, number]> = [
      [0, 56, 0],
      [95, 62, -75],
      [-85, 58, -60]
    ];
    for (let i = 0; i < rayCoords.length; i++) {
      const ray = new THREE.Mesh(rayGeo, this.rayMat);
      ray.position.set(rayCoords[i][0], rayCoords[i][1], rayCoords[i][2]);
      ray.rotation.z = 0.28;
      ray.rotation.x = 0.14;
      ray.name = `volumetric_shaft_${i}`;
      this.group.add(ray);
      this.rayMeshes.push(ray);
    }

    scene.add(this.group);
    this.applyMood(0);
  }

  get currentMood(): LightingMoodPreset {
    return LIGHTING_MOODS[this.currentMoodIndex];
  }

  /** Registers a material with Cascaded Shadow Maps (CSM) if active. */
  setupMaterial(material: THREE.Material): void {
    this.csm?.setupMaterial(material);
  }

  /** Cycles through Golden Hour -> Blue Hour -> Shanshui -> Night Qi. */
  cycleMood(): LightingMoodPreset {
    const next = (this.currentMoodIndex + 1) % LIGHTING_MOODS.length;
    this.applyMood(next);
    return LIGHTING_MOODS[next];
  }

  /** Applies one of the 4 Donghua mood presets across sky, fog, CSM, and rim uniforms. */
  applyMood(index: number): void {
    this.currentMoodIndex = ((index % LIGHTING_MOODS.length) + LIGHTING_MOODS.length) % LIGHTING_MOODS.length;
    const mood = LIGHTING_MOODS[this.currentMoodIndex];

    const fogColor = new THREE.Color(mood.fogColor);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.FogExp2(mood.fogColor, mood.fogDensity);

    this.skyMat.uniforms.uTopColor.value.setHex(mood.skyTop);
    this.skyMat.uniforms.uHorizonColor.value.setHex(mood.skyHorizon);
    this.skyMat.uniforms.uSunColor.value.setHex(mood.rimColor);

    const lightDir = new THREE.Vector3(...mood.sunDirection).normalize();
    // Shader sunDirection points TOWARD the sun (opposite CSM light direction)
    this.sharedUniforms.uSunDirection.value.copy(lightDir).negate();
    this.sharedUniforms.uRimColor.value.setHex(mood.rimColor);
    this.sharedUniforms.uRimStrength.value = mood.rimStrength;
    this.sharedUniforms.uHeightFogColor.value.copy(fogColor);
    this.sharedUniforms.uHeightFogBase.value = mood.heightFogBase;
    this.sharedUniforms.uHeightFogDensity.value = mood.heightFogDensity;
    this.sharedUniforms.uHeightFogFalloff.value = mood.heightFogFalloff;

    this.hemiLight.color.setHex(mood.hemiSky);
    this.hemiLight.groundColor.setHex(mood.hemiGround);
    this.hemiLight.intensity = mood.hemiIntensity;

    if (this.csm) {
      this.csm.lightDirection.copy(lightDir);
      this.csm.lightIntensity = mood.sunIntensity;
      for (const light of this.csm.lights) {
        light.color.setHex(mood.sunColor);
        light.intensity = mood.sunIntensity;
      }
    } else if (this.fallbackSun) {
      this.fallbackSun.color.setHex(mood.sunColor);
      this.fallbackSun.intensity = mood.sunIntensity;
    }

    this.mistMat.color.setHex(mood.skyHorizon);
    this.mistMat.opacity = mood.volumetricOpacity;
    this.rayMat.color.setHex(mood.rimColor);
    this.rayMat.opacity = mood.id === 'shanshui' ? 0.03 : mood.id === 'night-qi' ? 0.045 : 0.065;
  }

  /** Animates drifting volumetric valley mist and updates CSM frustums + sky anchor. */
  update(deltaSeconds: number, cameraPos: THREE.Vector3): void {
    this.sharedUniforms.uTime.value += deltaSeconds;
    const t = this.sharedUniforms.uTime.value;

    // Keep sky dome centered on camera so horizon never clips
    this.skyDome.position.copy(cameraPos);

    for (const m of this.mistPlanes) {
      const baseX = m.userData.baseX as number;
      const phase = m.userData.phase as number;
      m.position.x = baseX + Math.sin(t * 0.08 + phase) * 26;
      m.rotation.y = t * 0.015 + phase;
    }

    this.csm?.update();
  }

  dispose(): void {
    this.csm?.remove();
    this.csm?.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.mistPlanes[0]?.geometry.dispose();
    this.mistMat.dispose();
    this.rayMeshes[0]?.geometry.dispose();
    this.rayMat.dispose();
    this.group.parent?.remove(this.group);
    this.group.clear();
  }
}
