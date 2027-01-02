import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { ArchitecturePrimitives } from './ArchitecturePrimitives';

/**
 * Civic & residential Chinese Donghua building builders:
 * - Siheyuan (timber-framed courtyard house with moon gate & side wings)
 * - Diaojiaolou (stilt house elevated on timber pillars over slopes/water)
 * - Market Stall (tea stall, bamboo steamers, ceramic jars, fabric bolts, crates, lanterns)
 * - Interior Vignette (low table, cushions, folding screen pingfeng, incense burner, weapon rack)
 */

export function buildHall(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  width: number,
  depth: number,
  wallHeight: number,
  useImperialRoof = false
): THREE.Group {
  const g = new THREE.Group();

  // Stone foundation plinth
  const plinth = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(width + 1.2, 0.7, depth + 1.2)),
    mats.stone
  );
  plinth.position.y = 0.35;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

    const box = (
    w: number, h: number, d: number,
    x: number, y: number, z: number,
    material: THREE.Material, wall = true
  ): void => {
    const mesh = new THREE.Mesh(prim.track(new THREE.BoxGeometry(w, h, d)), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.wall = wall;
    g.add(mesh);
  };

  // Hollow walls with a doorway, plus a ceiling
  const t = 0.25;
  const side = (width - 1.6) / 2;
  const midY = 0.7 + wallHeight / 2;
  box(width, wallHeight, t, 0, midY, -depth / 2 + t / 2, mats.plaster);
  for (const s of [-1, 1]) {
    box(t, wallHeight, depth - t * 2, s * (width / 2 - t / 2), midY, 0, mats.plaster);
    box(side, wallHeight, t, s * (0.8 + side / 2), midY, depth / 2 - t / 2, mats.plaster);
  }
  box(1.6, wallHeight - 2.4, t, 0, 3.1 + (wallHeight - 2.4) / 2, depth / 2 - t / 2, mats.plaster);
  box(width, 0.15, depth, 0, 0.7 + wallHeight - 0.08, 0, mats.wood);

  // Furniture
  box(1.6, 0.42, 0.8, 0, 0.91, -depth / 2 + 1.1, mats.darkWood);
  box(0.6, 0.12, 0.6, -1.2, 0.76, -depth / 2 + 1.1, mats.silkBanner, false);
  box(1.1, 0.45, 2, width / 2 - 0.85, 0.93, -0.2, mats.silkBanner);
  box(0.4, 1.8, 1.4, -width / 2 + 0.5, 1.6, -0.2, mats.darkWood);
  const jarGeo = prim.track(new THREE.SphereGeometry(0.17, 8, 6));
  for (const z of [-0.65, -0.2, 0.25]) {
    const jar = new THREE.Mesh(jarGeo, mats.bronze);
    jar.position.set(-width / 2 + 0.5, 2.65, z);
    g.add(jar);
  }
  const inner = prim.createLantern('amber', 0.7);
  inner.position.set(0, 0.7 + wallHeight - 0.6, 0);
  g.add(inner);

  // Timber corner pillars
  const pillarGeo = prim.track(new THREE.CylinderGeometry(0.18, 0.21, wallHeight + 0.15, 7));
  const pillarMat = useImperialRoof ? mats.crimsonWood : mats.darkWood;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(sx * (width * 0.5 + 0.05), 0.7 + wallHeight * 0.5, sz * (depth * 0.5 + 0.05));
      p.castShadow = true;
      g.add(p);
    }
  }

  // Front lattice windows & glowing doorway
  const winL = prim.createLatticeWindow(1.3, 1.15);
  winL.position.set(-Math.max(width * 0.28, 1.55), 0.7 + wallHeight * 0.55, depth * 0.5 + 0.02);
  const winR = prim.createLatticeWindow(1.3, 1.15);
  winR.position.set(Math.max(width * 0.28, 1.55), 0.7 + wallHeight * 0.55, depth * 0.5 + 0.02);
  g.add(winL, winR);

    const hinge = new THREE.Group();
  hinge.position.set(-0.8, 1.9, depth * 0.5 - 0.12);
  hinge.userData.door = { open: false };
  const door = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.6, 2.4, 0.1)),
    mats.darkWood
  );
  door.position.x = 0.8;
  door.userData.wall = true;
  hinge.add(door);
  g.add(hinge);

  // Curved upturned roof
  const roof = new THREE.Mesh(
    prim.getCurvedRoofGeometry(width + 3.2, depth + 2.8, 2.8 + width * 0.12, 0.72),
    useImperialRoof ? mats.imperialTile : mats.roofTile
  );
  roof.position.y = 0.6 + wallHeight;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Front corner hanging lanterns
  for (const sx of [-1, 1]) {
    const lantern = prim.createLantern(useImperialRoof ? 'amber' : 'red', 0.85);
    lantern.position.set(sx * (width * 0.45), 0.7 + wallHeight - 0.55, depth * 0.5 + 0.9);
    g.add(lantern);
  }

  return g;
}

/** Builds a traditional timber-framed Siheyuan courtyard residence. */
export function buildSiheyuan(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): { group: THREE.Group; flames: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.name = 'siheyuan_house';
  const flames: THREE.Mesh[] = [];

  // Courtyard stone paving
  const floor = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(16, 0.24, 15)),
    mats.stone
  );
  floor.position.y = 0.12;
  floor.receiveShadow = true;
  group.add(floor);

  // Main rear hall
  const mainHall = buildHall(prim, mats, 10.5, 5.2, 3.6, false);
  mainHall.position.set(0, 0.1, -4.4);
  group.add(mainHall);

  // Left & right side wings
  const leftWing = buildHall(prim, mats, 4.4, 7.2, 2.9, false);
  leftWing.rotation.y = Math.PI / 2;
  leftWing.position.set(-5.6, 0.1, 0.6);
  const rightWing = buildHall(prim, mats, 4.4, 7.2, 2.9, false);
  rightWing.rotation.y = -Math.PI / 2;
  rightWing.position.set(5.6, 0.1, 0.6);
  group.add(leftWing, rightWing);

  // Front courtyard wall with Moon Gate
  const frontGate = prim.createMoonGateWall(16, 3.2, 1.4);
  frontGate.position.set(0, 0.1, 7.2);
  group.add(frontGate);

  // Courtyard brazier & stone lantern
  const brazier = prim.createBrazier(0.85);
  brazier.group.position.set(0, 0.24, 1.2);
  group.add(brazier.group);
  flames.push(brazier.flame);

  const lantern = prim.createStoneLantern();
  lantern.position.set(-2.8, 0.24, 2.5);
  group.add(lantern);

  return { group, flames };
}

/** Builds a cliffside/waterside stilt house (Diaojiaolou) with elevated balcony. */
export function buildDiaojiaolou(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  stiltHeight = 4.2
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'diaojiaolou_stilt_house';

  const w = 7.4;
  const d = 5.6;

  // Timber stilts reaching below ground/water
  const stiltGeo = prim.track(new THREE.CylinderGeometry(0.18, 0.22, stiltHeight + 2.2, 6));
  for (const sx of [-w * 0.44, 0, w * 0.44]) {
    for (const sz of [-d * 0.42, d * 0.42]) {
      const s = new THREE.Mesh(stiltGeo, mats.darkWood);
      s.position.set(sx, (stiltHeight - 2.2) * 0.5, sz);
      s.castShadow = true;
      g.add(s);
    }
  }

  // Timber platform & balcony railing
  const deck = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(w + 1.6, 0.35, d + 2.2)),
    mats.wood
  );
  deck.position.y = stiltHeight;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const rail = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(w + 1.6, 0.85, 0.14)),
    mats.darkWood
  );
  rail.position.set(0, stiltHeight + 0.58, d * 0.5 + 1.0);
  g.add(rail);

  const house = buildHall(prim, mats, w, d, 3.1, false);
  house.position.y = stiltHeight + 0.05;
  g.add(house);

  return g;
}

/** Builds a lively Chinese street market / tea stall with props and glowing lantern. */
export function buildMarketStall(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'market_stall';

  const postGeo = prim.track(new THREE.CylinderGeometry(0.08, 0.09, 2.75, 6));
  for (const sx of [-1.7, 1.7]) {
    for (const sz of [-1.05, 1.05]) {
      const p = new THREE.Mesh(postGeo, mats.darkWood);
      p.position.set(sx, 1.375, sz);
      p.castShadow = true;
      g.add(p);
    }
  }

  // Awning roof
  const awning = new THREE.Mesh(
    prim.getCurvedRoofGeometry(4.4, 3.1, 0.95, 0.28),
    mats.roofTile
  );
  awning.position.y = 2.6;
  awning.castShadow = true;
  g.add(awning);

  // Wooden counter + bamboo steamers + ceramic jars + crates
  const counter = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(3.3, 0.92, 0.85)),
    mats.wood
  );
  counter.position.set(0, 0.46, 0.55);
  counter.receiveShadow = true;
  counter.castShadow = true;
  g.add(counter);

  const steamer = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 8)),
    mats.strawHat
  );
  steamer.position.set(-0.8, 1.09, 0.55);
  const jar = new THREE.Mesh(
    prim.track(new THREE.SphereGeometry(0.28, 8, 6)),
    mats.bronze
  );
  jar.scale.y = 1.25;
  jar.position.set(0.65, 1.18, 0.55);
  const crate = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(0.75, 0.65, 0.65)),
    mats.wood
  );
  crate.position.set(-1.1, 0.325, -0.5);
  const fabric = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.14, 0.14, 0.95, 6)),
    mats.silkBanner
  );
  fabric.rotation.z = Math.PI / 2;
  fabric.position.set(0.2, 1.06, 0.52);
  g.add(steamer, jar, crate, fabric);

  const lantern = prim.createLantern('amber', 0.62);
  lantern.position.set(1.55, 2.25, 1.12);
  g.add(lantern);

  return g;
}

/** Builds an open pavilion interior vignette (low table, cushions, folding screen pingfeng, weapon rack). */
export function buildInteriorVignette(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'interior_vignette';

  // Folding screen (pingfeng)
  const screen = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(3.4, 2.1, 0.12)),
    mats.darkWood
  );
  screen.position.set(0, 1.05, -1.4);
  g.add(screen);

  // Low wooden tea table & cushions
  const table = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.8, 0.42, 0.95)),
    mats.darkWood
  );
  table.position.set(0, 0.21, 0.15);
  g.add(table);

  const cushionGeo = prim.track(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 8));
  for (const sx of [-1.2, 1.2]) {
    const c = new THREE.Mesh(cushionGeo, mats.silkBanner);
    c.position.set(sx, 0.06, 0.15);
    g.add(c);
  }

  // Weapon rack with stylized sword silhouettes
  const rack = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.6, 0.12, 0.18)),
    mats.darkWood
  );
  rack.position.set(2.3, 0.75, -0.8);
  const sword = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(0.08, 1.5, 0.05)),
    mats.marble
  );
  sword.position.set(2.3, 0.85, -0.78);
  sword.rotation.z = 0.2;
  g.add(rack, sword);

  return g;
}
