import type { BiomeColor, BiomeDefinition } from './BiomeTypes';

/** Converts a hex color (`0xRRGGBB`) to normalized RGB triplet. */
export function hexToBiomeColor(hex: number): BiomeColor {
  return {
    r: ((hex >> 16) & 0xff) / 255,
    g: ((hex >> 8) & 0xff) / 255,
    b: (hex & 0xff) / 255
  };
}

/**
 * Default semi-realistic Donghua fantasy biome definitions.
 * Tuned for readable silhouettes and atmospheric color separation.
 */
export const DEFAULT_BIOMES: readonly BiomeDefinition[] = Object.freeze([
  {
    id: 'grassland',
    label: 'Jade Grassland',
    minElevation: 0.5,
    maxElevation: 18,
    idealTemperature: 0.58,
    idealMoisture: 0.45,
    maxSlope: 0.24,
    priority: 1.0,
    baseColor: hexToBiomeColor(0x5e7d47),
    slopeColor: hexToBiomeColor(0x6f6754),
    foliage: {
      treeDensity: 0.16,
      bushDensity: 0.32,
      grassDensity: 0.85,
      rockDensity: 0.22,
      canopyTint: 0x4b773c,
      trunkTint: 0x5c4632,
      grassTint: 0x729349
    },
    tags: ['temperate', 'open']
  },
  {
    id: 'forest',
    label: 'Misty Pine Forest',
    minElevation: 1.0,
    maxElevation: 22,
    idealTemperature: 0.48,
    idealMoisture: 0.64,
    maxSlope: 0.28,
    priority: 1.05,
    baseColor: hexToBiomeColor(0x3f6137),
    slopeColor: hexToBiomeColor(0x5c584c),
    foliage: {
      treeDensity: 0.62,
      bushDensity: 0.58,
      grassDensity: 0.65,
      rockDensity: 0.3,
      canopyTint: 0x2f5a33,
      trunkTint: 0x4a3829,
      grassTint: 0x537341
    },
    tags: ['temperate', 'woodland']
  },
  {
    id: 'dense_forest',
    label: 'Ancient Deepwood',
    minElevation: 1.0,
    maxElevation: 20,
    idealTemperature: 0.55,
    idealMoisture: 0.82,
    maxSlope: 0.26,
    priority: 1.1,
    baseColor: hexToBiomeColor(0x2c4b2b),
    slopeColor: hexToBiomeColor(0x4b4c42),
    foliage: {
      treeDensity: 0.95,
      bushDensity: 0.78,
      grassDensity: 0.55,
      rockDensity: 0.35,
      canopyTint: 0x1f4528,
      trunkTint: 0x3d2c20,
      grassTint: 0x3d5c32
    },
    tags: ['humid', 'ancient', 'woodland']
  },
  {
    id: 'swamp',
    label: 'Mistveil Marsh',
    minElevation: -1.0,
    maxElevation: 4.5,
    idealTemperature: 0.68,
    idealMoisture: 0.88,
    maxSlope: 0.14,
    priority: 1.15,
    baseColor: hexToBiomeColor(0x45523a),
    slopeColor: hexToBiomeColor(0x4a4638),
    foliage: {
      treeDensity: 0.32,
      bushDensity: 0.54,
      grassDensity: 0.72,
      rockDensity: 0.28,
      canopyTint: 0x435733,
      trunkTint: 0x383126,
      grassTint: 0x58663a
    },
    tags: ['wetland', 'misty']
  },
  {
    id: 'desert',
    label: 'Amber Dunes',
    minElevation: 0.0,
    maxElevation: 16,
    idealTemperature: 0.86,
    idealMoisture: 0.18,
    maxSlope: 0.3,
    priority: 1.08,
    baseColor: hexToBiomeColor(0xb99864),
    slopeColor: hexToBiomeColor(0x9a7549),
    foliage: {
      treeDensity: 0.03,
      bushDensity: 0.08,
      grassDensity: 0.08,
      rockDensity: 0.48,
      canopyTint: 0x6f7344,
      trunkTint: 0x6b5539,
      grassTint: 0xa49658
    },
    tags: ['arid', 'warm']
  },
  {
    id: 'rocky_mountains',
    label: 'Ironstone Peaks',
    minElevation: 15,
    maxElevation: 34,
    idealTemperature: 0.36,
    idealMoisture: 0.42,
    maxSlope: 0.65,
    priority: 1.12,
    baseColor: hexToBiomeColor(0x6d7073),
    slopeColor: hexToBiomeColor(0x52555a),
    foliage: {
      treeDensity: 0.08,
      bushDensity: 0.12,
      grassDensity: 0.15,
      rockDensity: 0.82,
      canopyTint: 0x394f3d,
      trunkTint: 0x4d433b,
      grassTint: 0x687255
    },
    tags: ['highland', 'rocky']
  },
  {
    id: 'alpine',
    label: 'Cloudridge Alpine',
    minElevation: 24,
    maxElevation: 39,
    idealTemperature: 0.24,
    idealMoisture: 0.55,
    maxSlope: 0.5,
    priority: 1.18,
    baseColor: hexToBiomeColor(0x7c8782),
    slopeColor: hexToBiomeColor(0x5c6369),
    foliage: {
      treeDensity: 0.04,
      bushDensity: 0.09,
      grassDensity: 0.18,
      rockDensity: 0.65,
      canopyTint: 0x3d5c4e,
      trunkTint: 0x4c443c,
      grassTint: 0x6f8470
    },
    tags: ['highland', 'cold']
  },
  {
    id: 'snow',
    label: 'Celestial Snowcap',
    minElevation: 30,
    maxElevation: 100,
    idealTemperature: 0.1,
    idealMoisture: 0.62,
    maxSlope: 0.55,
    priority: 1.25,
    baseColor: hexToBiomeColor(0xdbe3ea),
    slopeColor: hexToBiomeColor(0x74808c),
    foliage: {
      treeDensity: 0.02,
      bushDensity: 0.03,
      grassDensity: 0.0,
      rockDensity: 0.5,
      canopyTint: 0x617a78,
      trunkTint: 0x4a433d,
      grassTint: 0xb8c8d4
    },
    tags: ['freezing', 'highland']
  }
]);
