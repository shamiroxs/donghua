import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { ArchitecturePrimitives } from './ArchitecturePrimitives';
import {
  buildDiaojiaolou,
  buildHall,
  buildInteriorVignette,
  buildMarketStall,
  buildSiheyuan
} from './CivicBuildings';
import {
  buildStoneArchBridge,
  buildTimberDock,
  buildWallSegment,
  buildWatchtower
} from './FortificationsTransit';
import {
  buildFormationArray,
  buildGiantStatue,
  buildPagoda,
  buildPailouGate,
  buildStele,
  buildTempleHall
} from './SacredMonuments';

export interface AnimatedDistrictRefs {
  flames: THREE.Mesh[];
  rings: THREE.Mesh[];
  talismans: THREE.Mesh[];
  floatingIslands: Array<{ group: THREE.Group; baseY: number; phase: number }>;
  boats: Array<{ group: THREE.Group; baseY: number; phase: number }>;
}

/** Builds a Border Village / Frontier Town with siheyuan, stilt houses, stalls, watchtower & lanterns. */
export function buildBorderVillage(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  anim: AnimatedDistrictRefs
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'district_border_village';

  // Dirt plaza foundation
  const plaza = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(24, 26, 0.35, 16)),
    mats.soilDirt
  );
  plaza.position.y = 0.05;
  plaza.receiveShadow = true;
  g.add(plaza);

  const s1 = buildSiheyuan(prim, mats);
  s1.group.position.set(-10, 0, -8);
  anim.flames.push(...s1.flames);
  g.add(s1.group);

  const s2 = buildDiaojiaolou(prim, mats, 3.2);
  s2.position.set(12, 0, -9);
  s2.rotation.y = -0.35;
  g.add(s2);

  // Market & tea stall row with hanging street lanterns
  for (let i = 0; i < 3; i++) {
    const stall = buildMarketStall(prim, mats);
    stall.position.set(-6 + i * 6.5, 0.12, 8.5);
    stall.rotation.y = Math.PI;
    g.add(stall);
  }

  // Interior courtyard vignette beside market
  const interior = buildInteriorVignette(prim, mats);
  interior.position.set(-14, 0.18, 6.5);
  g.add(interior);

  // Entrance spirit gate & frontier watchtower
  const gate = buildPailouGate(prim, mats);
  gate.scale.setScalar(0.82);
  gate.position.set(0, 0, 18);
  g.add(gate);

  const tower = buildWatchtower(prim, mats);
  tower.group.scale.setScalar(0.75);
  tower.group.position.set(17, 0, 11);
  anim.flames.push(tower.flame);
  g.add(tower.group);

  return g;
}

/** Builds a walled Ancient City / Trade Hub with clan manor, guild hall, market & watchtowers. */
export function buildAncientCity(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  anim: AnimatedDistrictRefs
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'district_ancient_city';

  const pad = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(58, 0.6, 54)),
    mats.stone
  );
  pad.position.y = 0.2;
  pad.receiveShadow = true;
  g.add(pad);

  // Perimeter city walls & corner watchtowers
  const wallN = buildWallSegment(prim, mats, 54, 4.8);
  wallN.position.set(0, 0.3, -25);
  const wallW = buildWallSegment(prim, mats, 48, 4.8);
  wallW.rotation.y = Math.PI / 2;
  wallW.position.set(-27, 0.3, 0);
  const wallE = buildWallSegment(prim, mats, 48, 4.8);
  wallE.rotation.y = Math.PI / 2;
  wallE.position.set(27, 0.3, 0);
  g.add(wallN, wallW, wallE);

  for (const [tx, tz] of [
    [-26, -24],
    [26, -24],
    [-26, 22],
    [26, 22]
  ] as const) {
    const wt = buildWatchtower(prim, mats);
    wt.group.position.set(tx, 0.3, tz);
    anim.flames.push(wt.flame);
    g.add(wt.group);
  }

  // Grand city gate checkpoint
  const gate = buildPailouGate(prim, mats);
  gate.position.set(0, 0.4, 24);
  g.add(gate);

  // Spirit / Soul Guild HQ (imperial tiled monumental hall with jade glass)
  const guild = buildHall(prim, mats, 16, 10, 6.2, true);
  guild.position.set(0, 0.5, -12);
  const guildOrb = new THREE.Mesh(prim.track(new THREE.OctahedronGeometry(1.1, 0)), mats.jade);
  guildOrb.position.set(0, 12.2, -12);
  g.add(guild, guildOrb);

  // Noble Clan Manor (Siheyuan) & Auction House Hall
  const clan = buildSiheyuan(prim, mats);
  clan.group.position.set(-14, 0.5, 4);
  clan.group.rotation.y = Math.PI / 2;
  anim.flames.push(...clan.flames);
  g.add(clan.group);

  const auction = buildHall(prim, mats, 12, 8.5, 4.8, false);
  auction.position.set(14, 0.5, 2);
  auction.rotation.y = -Math.PI / 2;
  g.add(auction);

  // Lantern-lined market street avenue
  for (let i = 0; i < 4; i++) {
    const st = buildMarketStall(prim, mats);
    st.position.set(-3.8 + (i % 2) * 7.6, 0.5, 11 + Math.floor(i / 2) * 6);
    st.rotation.y = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(st);
  }

  // Hanging calligraphy banners along avenue
  for (const bx of [-5.2, 5.2]) {
    const banner = prim.createBanner(3.2, 0.9);
    banner.position.set(bx, 2.2, 16.5);
    g.add(banner);
  }

  return g;
}

/**
 * Builds a Cultivation Sect & Academy peak campus featuring:
 * - Main ancestral temple hall (citang)
 * - 5-tier Scripture Pagoda
 * - Alchemy & Pill Pavilion (cauldron + flame array)
 * - Forging Hall (magma smelter + quenching pool)
 * - Training courtyard & glowing Teleportation Array
 */
export function buildCultivationSect(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  anim: AnimatedDistrictRefs
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'district_cultivation_sect';

  // Grand stone campus terrace
  const terrace = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(34, 38, 1.8, 24)),
    mats.stone
  );
  terrace.position.y = 0.7;
  terrace.receiveShadow = true;
  g.add(terrace);

  // Main Temple Hall
  const temple = buildTempleHall(prim, mats);
  temple.group.position.set(0, 1.5, -14);
  anim.flames.push(...temple.flames);
  g.add(temple.group);

  // 5-tier Scripture Pagoda
  const pagoda = buildPagoda(prim, mats, 5, 9.2);
  pagoda.position.set(20, 1.5, -4);
  g.add(pagoda);

  // Teleportation / Spirit Formation Array
  const array = buildFormationArray(prim, mats, 5.2);
  array.group.position.set(0, 1.6, 8);
  anim.rings.push(array.ring);
  g.add(array.group);

  // Alchemy & Pill Pavilion (cauldron + glowing flame array ring)
  const cauldron = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(1.6, 1.15, 2.4, 12)),
    mats.bronze
  );
  cauldron.position.set(-16, 2.8, 2);
  cauldron.castShadow = true;
  const pillRing = new THREE.Mesh(
    prim.track(new THREE.CircleGeometry(3.4, 24)),
    mats.magma
  );
  pillRing.rotation.x = -Math.PI / 2;
  pillRing.position.set(-16, 1.65, 2);
  g.add(cauldron, pillRing);

  // Forging & Weaponry Guild spot (magma smelter + anvil)
  const smelter = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(4.2, 2.2, 3.2)),
    mats.stone
  );
  smelter.position.set(-15, 2.6, 12);
  const magmaPool = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(2.8, 0.3, 1.8)),
    mats.magma
  );
  magmaPool.position.set(-15, 3.75, 12);
  g.add(smelter, magmaPool);

  // Giant Stone Guardian flanking the peak gate
  const guardian = buildGiantStatue(prim, mats, 0.72);
  guardian.position.set(-12, 1.5, 22);
  guardian.rotation.y = 0.25;
  g.add(guardian);

  // Inscribed contribution steles
  for (const sx of [-6, 6]) {
    const stele = buildStele(prim, mats);
    stele.position.set(sx, 1.6, 18);
    g.add(stele);
  }

  // Ceremonial sect entrance Pailou
  const gate = buildPailouGate(prim, mats);
  gate.position.set(0, 1.6, 26);
  g.add(gate);

  return g;
}

/** Builds a raised octagonal Arena / Tournament Coliseum with glowing protective barrier posts. */
export function buildTournamentArena(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  anim: AnimatedDistrictRefs
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'district_tournament_arena';

  const outer = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(18, 20, 2.2, 8)),
    mats.stone
  );
  outer.position.y = 1.1;
  outer.receiveShadow = true;
  g.add(outer);

  const stage = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(11.5, 12, 1.0, 8)),
    mats.marble
  );
  stage.position.y = 2.6;
  stage.receiveShadow = true;
  g.add(stage);

  const array = buildFormationArray(prim, mats, 6.2);
  array.group.position.set(0, 3.1, 0);
  anim.rings.push(array.ring);
  g.add(array.group);

  // Ranking pillars around arena perimeter
  const pillarGeo = prim.track(new THREE.CylinderGeometry(0.45, 0.55, 6.5, 8));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, mats.stone);
    p.position.set(Math.cos(a) * 15.8, 5.2, Math.sin(a) * 15.8);
    p.castShadow = true;
    const orb = new THREE.Mesh(prim.track(new THREE.OctahedronGeometry(0.55, 0)), mats.jade);
    orb.position.set(Math.cos(a) * 15.8, 9.1, Math.sin(a) * 15.8);
    g.add(p, orb);
  }

  return g;
}

/** Builds a Secret Realm Floating Palace Ruin hovering high above the valley. */
export function buildFloatingRuin(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  anim: AnimatedDistrictRefs
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'secret_realm_floating_ruin';

  // Craggy inverted floating rock island
  const rock = new THREE.Mesh(
    prim.track(new THREE.ConeGeometry(13, 18, 9)),
    mats.stone
  );
  rock.rotation.x = Math.PI;
  rock.position.y = -9;
  rock.castShadow = true;
  g.add(rock);

  const deck = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(12.2, 12.8, 1.2, 12)),
    mats.marble
  );
  deck.receiveShadow = true;
  g.add(deck);

  // Ruined pavilion / mini shrine
  const shrine = buildPagoda(prim, mats, 3, 5.2);
  shrine.position.set(0, 0.6, -2.2);
  g.add(shrine);

  // Spatial rift glowing rings hovering in front
  const riftRing = new THREE.Mesh(
    prim.track(new THREE.TorusGeometry(3.8, 0.16, 8, 32)),
    mats.runeGlow
  );
  riftRing.position.set(0, 5.2, 6.2);
  anim.rings.push(riftRing);
  g.add(riftRing);

  // Floating talismanic glowing lights around the island
  const talismanGeo = prim.track(new THREE.BoxGeometry(0.32, 0.92, 0.06));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const t = new THREE.Mesh(talismanGeo, mats.lanternAmber);
    t.position.set(Math.cos(a) * 14.5, 2.5 + (i % 2) * 2.2, Math.sin(a) * 14.5);
    t.userData.baseY = t.position.y;
    t.userData.phase = i * 1.05;
    anim.talismans.push(t);
    g.add(t);
  }

  return g;
}

export { buildStoneArchBridge, buildTimberDock };
