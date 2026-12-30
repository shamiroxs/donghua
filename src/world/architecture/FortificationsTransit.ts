import * as THREE from 'three';
import type { MaterialLibrary } from '../materials/MaterialLibrary';
import type { ArchitecturePrimitives } from './ArchitecturePrimitives';

/**
 * Fortifications & transit builders:
 * - Watchtower with beacon brazier
 * - Crenellated mountain/city wall segment
 * - Graceful stone arch bridge
 * - Covered corridor bridge (langqiao)
 * - Timber dock
 * - Sampan / Junk boat with curved hull and bow lantern
 */

export function buildWatchtower(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): { group: THREE.Group; flame: THREE.Mesh } {
  const group = new THREE.Group();
  group.name = 'watchtower';

  const base = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(5.6, 6.2, 5.6)),
    mats.stone
  );
  base.position.y = 3.1;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const deck = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(6.6, 0.5, 6.6)),
    mats.darkWood
  );
  deck.position.y = 6.45;
  group.add(deck);

  const postGeo = prim.track(new THREE.CylinderGeometry(0.18, 0.2, 3.4, 6));
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-2.4, 2.4]) {
      const p = new THREE.Mesh(postGeo, mats.crimsonWood);
      p.position.set(sx, 8.2, sz);
      p.castShadow = true;
      group.add(p);
    }
  }

  const roof = new THREE.Mesh(
    prim.getCurvedRoofGeometry(8.6, 8.6, 2.5, 0.85),
    mats.roofTile
  );
  roof.position.y = 9.75;
  roof.castShadow = true;
  group.add(roof);

  // Signal beacon brazier beside tower deck
  const beacon = prim.createBrazier(1.1);
  beacon.group.position.set(0, 6.7, 0);
  group.add(beacon.group);

  return { group, flame: beacon.flame };
}

export function buildWallSegment(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  length = 16,
  height = 4.6
): THREE.Group {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(length, height, 1.8)),
    mats.stone
  );
  wall.position.y = height * 0.5;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const capGeo = prim.track(new THREE.BoxGeometry(1.4, 0.85, 0.45));
  for (let x = -length * 0.45; x <= length * 0.45; x += 2.4) {
    const merlon = new THREE.Mesh(capGeo, mats.stone);
    merlon.position.set(x, height + 0.425, 0.7);
    g.add(merlon);
  }
  return g;
}

export function buildStoneArchBridge(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  length = 20,
  width = 4.8,
  archHeight = 2.8
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'stone_arch_bridge';

  const segs = 12;
  const step = length / segs;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const tm = (t0 + t1) * 0.5;
    const x = (tm - 0.5) * length;
    const archY = Math.sin(tm * Math.PI) * archHeight;

    const slab = new THREE.Mesh(
      prim.track(new THREE.BoxGeometry(step + 0.18, 0.8, width)),
      mats.marble
    );
    slab.position.set(x, archY, 0);
    slab.rotation.z = Math.cos(tm * Math.PI) * 0.25;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    for (const sz of [-width * 0.48, width * 0.48]) {
      const post = new THREE.Mesh(
        prim.track(new THREE.BoxGeometry(0.26, 1.15, 0.26)),
        mats.marble
      );
      post.position.set(x, archY + 0.9, sz);
      g.add(post);
    }
  }

  return g;
}

export function buildTimberDock(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary,
  length = 14,
  width = 4.2
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'timber_dock';

  const deck = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(width, 0.3, length)),
    mats.wood
  );
  deck.receiveShadow = true;
  deck.castShadow = true;
  g.add(deck);

  const postGeo = prim.track(new THREE.CylinderGeometry(0.16, 0.18, 4.5, 6));
  for (let z = -length * 0.44; z <= length * 0.44; z += 4.2) {
    for (const sx of [-width * 0.44, width * 0.44]) {
      const post = new THREE.Mesh(postGeo, mats.darkWood);
      post.position.set(sx, -1.65, z);
      g.add(post);
    }
  }

  const lantern = prim.createLantern('amber', 0.72);
  lantern.position.set(width * 0.44, 1.65, length * 0.44);
  const pole = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.08, 0.09, 2.2, 6)),
    mats.darkWood
  );
  pole.position.set(width * 0.44, 1.0, length * 0.44);
  g.add(pole, lantern);
  return g;
}

export function buildSampanBoat(
  prim: ArchitecturePrimitives,
  mats: MaterialLibrary
): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sampan_boat';

  const hull = new THREE.Mesh(
    prim.track(new THREE.BoxGeometry(1.75, 0.65, 5.4)),
    mats.darkWood
  );
  hull.position.y = 0.2;
  hull.castShadow = true;
  g.add(hull);

  // Curved arched bamboo canopy
  const canopy = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.95, 0.95, 2.4, 8, 1, false, 0, Math.PI)),
    mats.strawHat
  );
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(0, 0.55, -0.2);
  g.add(canopy);

  // Glowing bow lantern
  const bowPost = new THREE.Mesh(
    prim.track(new THREE.CylinderGeometry(0.04, 0.05, 1.25, 5)),
    mats.darkWood
  );
  bowPost.position.set(0, 0.95, 2.55);
  const lantern = prim.createLantern('amber', 0.55);
  lantern.position.set(0, 1.48, 2.75);
  g.add(bowPost, lantern);

  return g;
}
