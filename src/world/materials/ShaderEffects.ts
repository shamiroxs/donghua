import * as THREE from 'three';

/** Shared mutable atmospheric uniforms updated each frame by AtmosphereSystem. */
export interface DonghuaShaderUniforms {
  uTime: { value: number };
  uSunDirection: { value: THREE.Vector3 };
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uHeightFogColor: { value: THREE.Color };
  uHeightFogBase: { value: number };
  uHeightFogDensity: { value: number };
  uHeightFogFalloff: { value: number };
}

export function createDonghuaUniforms(): DonghuaShaderUniforms {
  return {
    uTime: { value: 0 },
    uSunDirection: { value: new THREE.Vector3(0.55, 0.58, 0.6).normalize() },
    uRimColor: { value: new THREE.Color(0xffdfa8) },
    uRimStrength: { value: 0.35 },
    uHeightFogColor: { value: new THREE.Color(0x9fc2d9) },
    uHeightFogBase: { value: 6.0 },
    uHeightFogDensity: { value: 0.0042 },
    uHeightFogFalloff: { value: 0.045 }
  };
}

export interface DonghuaEffectOptions {
  /** Adds smooth world-space exponential height fog (valley mist). */
  heightFog?: boolean;
  /** Adds view-dependent Fresnel rim light matching the current mood sun/rim color. */
  fresnelRim?: boolean;
  /** Adds lightweight subsurface scattering wrap/backlight translucency. */
  subsurface?: boolean;
  subsurfaceColor?: number;
  subsurfaceStrength?: number;
}

/**
 * Composes Donghua GLSL enhancements (height fog, Fresnel rim light, subsurface scattering)
 * onto a `MeshStandardMaterial` / `MeshPhysicalMaterial` while preserving any previous
 * `onBeforeCompile` hook (including Three.js CSM shadow injection).
 */
export function applyDonghuaEffects(
  material: THREE.MeshStandardMaterial,
  shared: DonghuaShaderUniforms,
  options: DonghuaEffectOptions
): void {
  const prevCompile = material.onBeforeCompile;
  const keyTag =
    `donghua_${options.heightFog ? 'hf' : ''}_${options.fresnelRim ? 'fr' : ''}_${options.subsurface ? 'sss' : ''}`;
  const prevKey = material.customProgramCacheKey?.bind(material);

  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}_${keyTag}`;

  const sssColor = new THREE.Color(options.subsurfaceColor ?? 0x86d468);
  const sssStrength = options.subsurfaceStrength ?? 0.55;

  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.call(material, shader, renderer);

    shader.uniforms.uSunDirection = shared.uSunDirection;
    shader.uniforms.uRimColor = shared.uRimColor;
    shader.uniforms.uRimStrength = shared.uRimStrength;
    shader.uniforms.uHeightFogColor = shared.uHeightFogColor;
    shader.uniforms.uHeightFogBase = shared.uHeightFogBase;
    shader.uniforms.uHeightFogDensity = shared.uHeightFogDensity;
    shader.uniforms.uHeightFogFalloff = shared.uHeightFogFalloff;
    shader.uniforms.uSssColor = { value: sssColor };
    shader.uniforms.uSssStrength = { value: sssStrength };

    // Pass world position & normal cleanly
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vDonghuaWorldPos;
varying vec3 vDonghuaWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 dwPos = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  dwPos = instanceMatrix * dwPos;
#endif
dwPos = modelMatrix * dwPos;
vDonghuaWorldPos = dwPos.xyz;
mat3 dwNMat = mat3( modelMatrix );
#ifdef USE_INSTANCING
  dwNMat = dwNMat * mat3( instanceMatrix );
#endif
vDonghuaWorldNormal = normalize( dwNMat * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
uniform vec3 uSunDirection;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform vec3 uHeightFogColor;
uniform float uHeightFogBase;
uniform float uHeightFogDensity;
uniform float uHeightFogFalloff;
uniform vec3 uSssColor;
uniform float uSssStrength;
varying vec3 vDonghuaWorldPos;
varying vec3 vDonghuaWorldNormal;`
    );

    const extras: string[] = [];

    if (options.subsurface) {
      extras.push(`
  vec3 dViewDir = normalize( cameraPosition - vDonghuaWorldPos );
  float dBackLit = pow( clamp( dot( dViewDir, -uSunDirection ), 0.0, 1.0 ), 2.6 );
  float dWrap = clamp( ( dot( normalize( vDonghuaWorldNormal ), uSunDirection ) + 0.45 ) / 1.45, 0.0, 1.0 );
  gl_FragColor.rgb += uSssColor * uSssStrength * ( dBackLit * 0.85 + dWrap * 0.22 );`);
    }

    if (options.fresnelRim) {
      extras.push(`
  vec3 dRimView = normalize( cameraPosition - vDonghuaWorldPos );
  float dFresnel = pow( 1.0 - clamp( dot( normalize( vDonghuaWorldNormal ), dRimView ), 0.0, 1.0 ), 3.2 );
  gl_FragColor.rgb += uRimColor * uRimStrength * dFresnel;`);
    }

    if (options.heightFog) {
      extras.push(`
  float dDist = length( vDonghuaWorldPos - cameraPosition );
  float dH = max( 0.0, vDonghuaWorldPos.y - uHeightFogBase );
  float dHFog = 1.0 - exp( -dDist * uHeightFogDensity * exp( -dH * uHeightFogFalloff ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, uHeightFogColor, clamp( dHFog, 0.0, 0.88 ) );`);
    }

    if (extras.length > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
{${extras.join('\n')}
}`
      );
    }
  };
  material.needsUpdate = true;
}

/**
 * Custom GLSL water shader definition combining animated waves, Fresnel rim,
 * shimmering water caustics, shoreline fade, and optional planar reflection texture
 * (compatible with Three.js `Reflector` custom `shader` option).
 */
export function createWaterShader(
  shared: DonghuaShaderUniforms,
  causticsTexture: THREE.Texture | null,
  enablePlanarReflection: boolean
) {
  return {
    name: 'DonghuaWaterShader',
    uniforms: {
      color: { value: new THREE.Color(0x1f6478) },
      tDiffuse: { value: null },
      textureMatrix: { value: new THREE.Matrix4() },
      tCaustics: { value: causticsTexture },
      uTime: shared.uTime,
      uSunDirection: shared.uSunDirection,
      uRimColor: shared.uRimColor,
      uHeightFogColor: shared.uHeightFogColor,
      uHeightFogBase: shared.uHeightFogBase,
      uHeightFogDensity: shared.uHeightFogDensity,
      uHeightFogFalloff: shared.uHeightFogFalloff,
      uUseReflection: { value: enablePlanarReflection ? 1.0 : 0.0 },
      uOpacity: { value: 0.86 }
    },
    vertexShader: /* glsl */ `
uniform mat4 textureMatrix;
varying vec4 vReflUv;
varying vec3 vWorldPos;
void main() {
  vec4 worldPosition = modelMatrix * vec4( position, 1.0 );
  vWorldPos = worldPosition.xyz;
  vReflUv = textureMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 color;
uniform sampler2D tDiffuse;
uniform sampler2D tCaustics;
uniform float uTime;
uniform vec3 uSunDirection;
uniform vec3 uRimColor;
uniform vec3 uHeightFogColor;
uniform float uHeightFogBase;
uniform float uHeightFogDensity;
uniform float uHeightFogFalloff;
uniform float uUseReflection;
uniform float uOpacity;

varying vec4 vReflUv;
varying vec3 vWorldPos;

void main() {
  vec2 p = vWorldPos.xz;
  // Multi-wave animated water surface normal perturbation
  float w1 = sin( p.x * 0.19 + uTime * 1.1 ) * cos( p.y * 0.17 - uTime * 0.85 );
  float w2 = sin( ( p.x * 0.31 - p.y * 0.27 ) + uTime * 1.45 );
  float w3 = cos( ( p.x * 0.11 + p.y * 0.39 ) - uTime * 0.65 );
  vec3 normal = normalize( vec3( ( w1 + w2 * 0.6 ) * 0.085, 1.0, ( w3 + w2 * 0.5 ) * 0.085 ) );

  vec3 viewDir = normalize( cameraPosition - vWorldPos );
  float fresnel = pow( 1.0 - max( dot( normal, viewDir ), 0.0 ), 3.4 );
  fresnel = clamp( 0.08 + fresnel * 0.92, 0.0, 1.0 );

  // Dual-layer animated caustics shimmer
  vec2 cUv1 = p * 0.045 + vec2( uTime * 0.028, -uTime * 0.019 );
  vec2 cUv2 = p * 0.068 + vec2( -uTime * 0.021, uTime * 0.032 );
  float caust = ( texture2D( tCaustics, cUv1 ).r + texture2D( tCaustics, cUv2 ).r ) * 0.5;
  vec3 causticGlow = vec3( 0.32, 0.72, 0.78 ) * pow( caust, 1.6 ) * 0.48;

  // Deep vs shallow base color with subtle wave tint
  vec3 deepColor = mix( color * 0.55, color * 1.25, 0.5 + 0.5 * w1 );
  vec3 baseCol = deepColor + causticGlow;

  // Planar reflection sample distorted subtly by animated waves
  vec3 reflCol = mix( vec3( 0.45, 0.62, 0.78 ), uRimColor, 0.25 );
  if ( uUseReflection > 0.5 && vReflUv.w > 0.001 ) {
    vec2 distUv = vReflUv.xy / vReflUv.w + normal.xz * 0.045;
    reflCol = texture2D( tDiffuse, clamp( distUv, 0.002, 0.998 ) ).rgb;
  }

  vec3 halfVec = normalize( uSunDirection + viewDir );
  float spec = pow( max( dot( normal, halfVec ), 0.0 ), 96.0 ) * 1.35;

  vec3 finalCol = mix( baseCol, reflCol, fresnel * 0.72 ) + uRimColor * spec;

  // Match scene exponential height fog
  float dist = length( vWorldPos - cameraPosition );
  float h = max( 0.0, vWorldPos.y - uHeightFogBase );
  float hFog = 1.0 - exp( -dist * uHeightFogDensity * exp( -h * uHeightFogFalloff ) );
  finalCol = mix( finalCol, uHeightFogColor, clamp( hFog, 0.0, 0.9 ) );

  gl_FragColor = vec4( finalCol, uOpacity );
}`
  };
}
