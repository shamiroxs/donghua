import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { HeightModifier } from '../terrain/TerrainConfig';
import type { TerrainGenerator } from '../terrain/TerrainGenerator';
import { smoothstep } from '../WorldCoordinates';
import { ArchitecturePrimitives } from './ArchitecturePrimitives';
import {
  buildAncientCity,
  buildBorderVillage,
  buildCultivationSect,
  buildFloatingRuin,
  buildTournamentArena,
  type AnimatedDistrictRefs
} from './DistrictTemplates';
import {
  buildSampanBoat,
  buildStoneArchBridge,
  buildTimberDock
} from './FortificationsTransit';

interface FlattenPad {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly blend: number;
  readonly targetY: number;
}

/**
 * Places iconic Donghua districts (Border Village, Ancient City, Cultivation Sect,
 * Tournament Arena, Floating Ruin, Bridge, Dock, Sampan Boats) with deterministic
 * terrain flattening so every structure rests seamlessly on the landscape.
 */
export class SettlementManager {
  readonly group = new THREE.Group();
  readonly pads: FlattenPad[] = [];

  private readonly prim: ArchitecturePrimitives;
  private readonly anim: AnimatedDistrictRefs = {
    flames: [],
    rings: [],
    talismans: [],
    floatingIslands: [],
    boats: []
  };
  private elapsed = 0;

  constructor(private readonly mats: MaterialLibrary) {
    this.group.name = 'donghua_settlements';
    this.prim = new ArchitecturePrimitives(mats);
  }

  /**
   * Computes plateau heights and returns a `HeightModifier` that gently flattens
   * village, city, sect, and arena sites BEFORE terrain chunks generate.
   */
  prepareLayout(terrain: TerrainGenerator, seaLevel: number): HeightModifier {
    this.pads.length = 0;

    const specs: ReadonlyArray<{ x: number; z: number; radius: number; blend: number; minAboveSea: number }> = [
      // Border Village (starter landmark nearby!)
      { x: 0, z: 0, radius: 26, blend: 16, minAboveSea: 3.0 },
      // Ancient City / Trade Hub
      { x: -78, z: -56, radius: 34, blend: 20, minAboveSea: 4.0 },
      // Multi-Peak Cultivation Sect & Academy
      { x: 86, z: -64, radius: 38, blend: 22, minAboveSea: 14.0 },
      // Tournament Arena / Coliseum
      { x: -58, z: 68, radius: 22, blend: 15, minAboveSea: 3.5 }
    ];

    for (const s of specs) {
      const natural = terrain.heightmaps.sampleBaseHeight(s.x, s.z);
      this.pads.push({
        x: s.x,
        z: s.z,
        radius: s.radius,
        blend: s.blend,
        targetY: Math.max(seaLevel + s.minAboveSea, natural)
      });
    }

    return (worldX: number, worldZ: number, baseHeight: number): number => {
      let h = baseHeight;
      for (let i = 0; i < this.pads.length; i++) {
        const pad = this.pads[i];
        const dist = Math.hypot(worldX - pad.x, worldZ - pad.z);
        const outer = pad.radius + pad.blend;
        if (dist >= outer) continue;
        const t = 1 - smoothstep(pad.radius, outer, dist);
        h = h + (pad.targetY - h) * t;
      }
      return h;
    };
  }

  /** Instantiates all district 3D groups anchored cleanly onto flattened plateaus. */
  buildDistricts(terrain: TerrainGenerator, seaLevel: number): void {
    this.clear();

    const villageY = this.pads[0]?.targetY ?? terrain.sampleHeight(0, 0);
    const cityY = this.pads[1]?.targetY ?? terrain.sampleHeight(-78, -56);
    const sectY = this.pads[2]?.targetY ?? terrain.sampleHeight(86, -64);
    const arenaY = this.pads[3]?.targetY ?? terrain.sampleHeight(-58, 68);

    const village = buildBorderVillage(this.prim, this.mats, this.anim);
    village.position.set(0, villageY, 0);
    this.group.add(village);

    const city = buildAncientCity(this.prim, this.mats, this.anim);
    city.position.set(-78, cityY, -56);
    city.rotation.y = 0.25;
    this.group.add(city);

    const sect = buildCultivationSect(this.prim, this.mats, this.anim);
    sect.position.set(86, sectY, -64);
    sect.rotation.y = -0.35;
    this.group.add(sect);

    const arena = buildTournamentArena(this.prim, this.mats, this.anim);
    arena.position.set(-58, arenaY, 68);
    this.group.add(arena);

    // Floating Secret Realm Palace high above the valley
    const floating = buildFloatingRuin(this.prim, this.mats, this.anim);
    const floatBaseY = sectY + 46;
    floating.position.set(16, floatBaseY, -108);
    this.anim.floatingIslands.push({ group: floating, baseY: floatBaseY, phase: 0.4 });
    this.group.add(floating);

    // Scenic stone arch bridge near starter village & water
    const bridge = buildStoneArchBridge(this.prim, this.mats, 24, 5.2, 3.2);
    bridge.position.set(36, Math.max(seaLevel + 0.6, terrain.sampleHeight(36, 18)), 18);
    bridge.rotation.y = 0.45;
    bridge.userData.noCollide = true;
    this.group.add(bridge);

    // Timber dock & gentle bobbing sampan fishing boats
    const dock = buildTimberDock(this.prim, this.mats, 14, 4.4);
    dock.position.set(22, seaLevel + 0.85, 38);
    dock.userData.noCollide = true;
    this.group.add(dock);

    for (let i = 0; i < 2; i++) {
      const boat = buildSampanBoat(this.prim, this.mats);
      boat.position.set(14 + i * 16, seaLevel + 0.12, 48 + i * 10);
      boat.rotation.y = i === 0 ? 0.8 : -0.6;
      this.anim.boats.push({ group: boat, baseY: seaLevel + 0.12, phase: i * 1.9 });
      boat.userData.noCollide = true;
      this.group.add(boat);
    }
  }

  /** Animates flickering braziers, rotating qi rune arrays, floating islands, talismans, and boats. */
  update(deltaSeconds: number): void {
    this.elapsed += deltaSeconds;
    const t = this.elapsed;

    for (let i = 0; i < this.anim.flames.length; i++) {
      const f = this.anim.flames[i];
      const pulse = 0.88 + Math.sin(t * 9.5 + i * 1.7) * 0.16;
      f.scale.set(0.95 + Math.sin(t * 7.2 + i) * 0.08, pulse, 0.95);
    }

    for (let i = 0; i < this.anim.rings.length; i++) {
      this.anim.rings[i].rotation.z = t * (0.28 + (i % 2) * 0.14);
    }

    for (const tal of this.anim.talismans) {
      const baseY = tal.userData.baseY as number;
      const phase = tal.userData.phase as number;
      tal.position.y = baseY + Math.sin(t * 1.6 + phase) * 0.65;
      tal.rotation.y = t * 0.8 + phase;
    }

    for (const fi of this.anim.floatingIslands) {
      fi.group.position.y = fi.baseY + Math.sin(t * 0.45 + fi.phase) * 1.4;
    }

    for (const b of this.anim.boats) {
      b.group.position.y = b.baseY + Math.sin(t * 1.25 + b.phase) * 0.14;
      b.group.rotation.z = Math.sin(t * 0.95 + b.phase) * 0.04;
    }
  }

  /** Returns true if a world XZ point lies inside a flattened district footprint (prevents trees inside houses!). */
  isInsideSettlement = (worldX: number, worldZ: number): boolean => {
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const dx = worldX - p.x;
      const dz = worldZ - p.z;
      const r = p.radius + 4;
      if (dx * dx + dz * dz <= r * r) {
        return true;
      }
    }
    return false;
  };

  /** Returns walkable ground/platform Y for Player Mode snapping. */
  sampleWalkableHeight(worldX: number, worldZ: number, terrainY: number): number {
    let best = terrainY;
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const dist = Math.hypot(worldX - p.x, worldZ - p.z);
      if (dist <= p.radius * 0.95) {
        best = Math.max(best, p.targetY + 0.35);
      }
    }
    return best;
  }

  clear(): void {
    this.group.clear();
    this.anim.flames.length = 0;
    this.anim.rings.length = 0;
    this.anim.talismans.length = 0;
    this.anim.floatingIslands.length = 0;
    this.anim.boats.length = 0;
  }

  dispose(): void {
    this.clear();
    this.prim.dispose();
    this.group.parent?.remove(this.group);
  }
}
