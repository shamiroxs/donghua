import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { ArchitecturePrimitives } from './ArchitecturePrimitives';
import { buildHall } from './CivicBuildings';

/**
 * Sacred & monumental Donghua structures:
 * - Multi-tier Pagoda (3-5 tiers with upturned eaves, hanging lanterns, bronze finial)
 * - Ancestral Shrine / Temple Hall (citang)
 * - Giant Stone Guardian / Buddha Statue on lotus plinth
 * - Triple-arch Spirit Gate (Pailou)
 * - Weathered inscribed Stele
 * - Glowing rotating Qi / Teleportation Formation Array
 */

export function buildPagoda(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  tiers = 5,
  baseWidth = 10.5
): THREE.Group {
  const g = new THREE.Group();
  g.name = `pagoda_${tiers}_tier`;

  // Stepped stone foundation
  const base = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(baseWidth + 3.6, 1.6, baseWidth + 3.6)),
    mats.stone
  );
  base.position.y = 0.8;
  base.receiveShadow = true;
  base.castShadow = true;
  g.add(base);

  const stairs = prim.createStaircase(4.2, 1.6, 3.0, 5);
  stairs.position.set(0, 0, baseWidth * 0.5 + 3.1);
  g.add(stairs);

  let y = 1.6;
  for (let t = 0; t < tiers; t++) {
    const scale = Math.pow(0.84, t);
    const w = baseWidth * scale;
    const floorH = 3.55 * (1 - t * 0.04);

    const core = new THREE.Mesh(
      prim.track(new THREE.BoxGeometry(w, floorH, w)),
      t % 2 === 0 ? mats.crimsonWood : mats.plaster
    );
    core.position.y = y + floorH * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    g.add(core);

    const roof = new THREE.Mesh(
      prim.getCurvedRoofGeometry(w + 4.4 * scale, w + 4.4 * scale, 2.05 * scale, 0.92 * scale),
      mats.imperialTile
    );
    roof.position.y = y + floorH - 0.15;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(roof);

    // Corner glowing lanterns hanging from flying eaves
    if (t < 3) {
      const off = (w + 3.6 * scale) * 0.5;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lantern = prim.createLantern('amber', 0.72 * scale);
          lantern.position.set(sx * off, y + floorH - 0.35, sz * off);
          g.add(lantern);
        }
      }
    }

    y += floorH + 0.65 * scale;
  }

  // Bronze & jade spirit spire finial
  const spire = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.1, 0.52, 5.2, 8)),
    mats.bronze
  );
  spire.position.y = y + 2.4;
  spire.castShadow = true;
  g.add(spire);

  const orb = new THREE.Mesh(
    prim.track(new THREE.OctahedronGeometry(0.75, 0)),
    mats.jade
  );
  orb.position.y = y + 5.1;
  g.add(orb);

  return g;
}

/** Builds a ceremonial triple-arch Pailou spirit gate. */
export function buildPailouGate(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'pailou_spirit_gate';

  const pillarX = [-5.4, -2.4, 2.4, 5.4];
  const heights = [6.2, 7.8, 7.8, 6.2];

  for (let i = 0; i < pillarX.length; i++) {
    const h = heights[i];
    const p = new THREE.Mesh(
      prim.track(new THREE.CylinderGeometry(0.28, 0.34, h, 8)),
      mats.crimsonWood
    );
    p.position.set(pillarX[i], h * 0.5, 0);
    p.castShadow = true;
    g.add(p);

    const plinth = new THREE.Mesh(
      prim.track(new THREE.BoxGeometry(1.05, 0.75, 1.05)),
      mats.marble
    );
    plinth.position.set(pillarX[i], 0.375, 0);
    g.add(plinth);
  }

  // Crossbeams
  const beam = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(12.2, 0.65, 0.7)),
    mats.darkWood
  );
  beam.position.y = 5.4;
  const plaque = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(3.2, 1.15, 0.3)),
    mats.jade
  );
  plaque.position.set(0, 6.6, 0.25);
  g.add(beam, plaque);

  // Center high curved roof + two side lower roofs
  const centerRoof = new THREE.Mesh(
    prim.getCurvedRoofGeometry(7.2, 3.0, 2.1, 0.85),
    mats.imperialTile
  );
  centerRoof.position.y = 7.6;
  centerRoof.castShadow = true;

  for (const sx of [-1, 1]) {
    const sideRoof = new THREE.Mesh(
      prim.getCurvedRoofGeometry(4.4, 2.4, 1.45, 0.58),
      mats.roofTile
    );
    sideRoof.position.set(sx * 4.1, 6.0, 0);
    sideRoof.castShadow = true;
    g.add(sideRoof);
  }

  g.add(centerRoof);
  return g;
}

/** Builds a grand Temple / Ancestral Shrine Hall (Citang) with incense courtyard. */
export function buildTempleHall(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): { group: THREE.Group; flames: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.name = 'temple_hall_citang';
  const flames: THREE.Mesh[] = [];

  const terrace = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(22, 1.8, 16)),
    mats.marble
  );
  terrace.position.y = 0.9;
  terrace.receiveShadow = true;
  group.add(terrace);

  const stairs = prim.createStaircase(6.2, 1.8, 4.2, 6);
  stairs.position.set(0, 0, 10.1);
  group.add(stairs);

  const hall = buildHall(prim, mats, 14.5, 9.2, 5.2, true);
  hall.position.set(0, 1.8, -1.2);
  group.add(hall);

  for (const sx of [-3.6, 3.6]) {
    const br = prim.createBrazier(1.25);
    br.group.position.set(sx, 1.8, 6.2);
    group.add(br.group);
    flames.push(br.flame);
  }

  return { group, flames };
}

/** Builds a giant seated stone Guardian / Buddha statue on a lotus plinth. */
export function buildGiantStatue(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  scale = 1.0
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'giant_stone_statue';

  const plinth = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(4.2, 4.8, 2.2, 12)),
    mats.stone
  );
  plinth.position.y = 1.1;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const baseBody = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(2.2, 3.5, 4.2, 10)),
    mats.stone
  );
  baseBody.position.y = 4.3;
  baseBody.castShadow = true;

  const torso = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(1.55, 2.2, 4.6, 10)),
    mats.stone
  );
  torso.position.y = 8.4;
  torso.castShadow = true;

  const head = new THREE.Mesh(
    prim.track(new THREE.SphereGeometry(1.38, 12, 10)),
    mats.stone
  );
  head.position.y = 11.8;
  head.castShadow = true;

  const halo = new THREE.Mesh(
    prim.track(new THREE.TorusGeometry(2.9, 0.2, 8, 28)),
    mats.jade
  );
  halo.position.set(0, 11.4, -1.2);

  g.add(plinth, baseBody, torso, head, halo);
  g.scale.setScalar(scale);
  return g;
}

/** Builds a weathered inscribed stone stele with glowing faint rune hint. */
export function buildStele(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.6, 0.6, 1.1)),
    mats.stone
  );
  base.position.y = 0.3;
  const slab = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.2, 3.2, 0.42)),
    mats.stone
  );
  slab.position.y = 2.2;
  slab.castShadow = true;
  const rune = new THREE.Mesh(
    prim.track(new THREE.PlaneGeometry(0.75, 2.1)),
    mats.runeGlow
  );
  rune.position.set(0, 2.25, 0.23);
  g.add(base, slab, rune);
  return g;
}

/** Builds a glowing rotating Qi / Teleportation Formation Array. */
export function buildFormationArray(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  radius = 4.5
): { group: THREE.Group; ring: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = 'formation_array';

  const pad = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(radius, radius + 0.4, 0.35, 24)),
    mats.marble
  );
  pad.position.y = 0.175;
  pad.receiveShadow = true;

  const ring = new THREE.Mesh(
    prim.track(new THREE.CircleGeometry(radius * 0.92, 32)),
    mats.runeGlow
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.38;

  group.add(pad, ring);
  return { group, ring };
}
