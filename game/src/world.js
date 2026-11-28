// The island itself. world.js owns the voxel grid and nothing else: it grows a floating garden
// from a seed (rim, hills, pond, trees, garden ring, hidden seed pods, dew crystals), answers
// block queries for every other system, and keeps its light bookkeeping honest after an edit.
// It never draws.
import {
  AIR, BLOCKS, CRYSTAL, DIRT, GLOW, GRASS, LEAVES, POD, STONE, WATER, WOOD, WORLD,
} from './config.js';
import { createRandom, fbm2, noise2 } from './random.js';

export class World {
  constructor(seed = 7) {
    this.seed = seed;
    this.sx = WORLD.sx;
    this.sy = WORLD.sy;
    this.sz = WORLD.sz;
    this.data = new Uint8Array(this.sx * this.sy * this.sz);
    this.top = new Int16Array(this.sx * this.sz);
    this.glows = [];
    this.pods = [];
    this.landmarks = [];
    this.obelisk = null;
    this.center = { x: (this.sx - 1) / 2, z: (this.sz - 1) / 2 };
    this.spawn = { x: this.sx / 2, y: 30, z: this.sz / 2 };
    this.garden = { x: this.sx / 2, z: this.sz / 2, y: 30, radius: 4 };
    this.pond = { x: 0, z: 0, y: 0, radius: 4.5 };
    this.random = createRandom(seed);
    this.generate();
  }

  // ---------------------------------------------------------------------------------------
  // Grid queries
  // ---------------------------------------------------------------------------------------

  index(x, y, z) {
    return (y * this.sz + z) * this.sx + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return AIR;
    return this.data[this.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return;
    this.data[this.index(x, y, z)] = id;
  }

  isSolid(x, y, z) {
    return BLOCKS[this.get(x, y, z)].solid;
  }

  /** The highest non-water block of a column; drives the sky light and where things sit. */
  heightAt(x, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return 0;
    return this.top[z * this.sx + x];
  }

  /** Brightness of a cell: open sky above, falling off underground, plus nearby glow. */
  lightAt(x, y, z) {
    const column = this.top[z * this.sx + x] ?? 0;
    let light = y >= column ? 1 : Math.max(0.4, 1 - (column - y) * 0.07);
    for (const glow of this.glows) {
      const dx = glow.x - x;
      const dy = glow.y - y;
      const dz = glow.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 36) continue;
      const falloff = 1 - Math.sqrt(d2) / 6;
      light += glow.power * falloff * falloff * 1.5;
    }
    return Math.min(1.65, light);
  }

  /** Recompute the sky heights and the list of glowing cells after generation or a big edit. */
  rebuildLights() {
    for (let z = 0; z < this.sz; z += 1) {
      for (let x = 0; x < this.sx; x += 1) {
        let top = 0;
        for (let y = this.sy - 1; y >= 0; y -= 1) {
          const id = this.data[this.index(x, y, z)];
          if (id !== AIR && id !== WATER) { top = y; break; }
        }
        this.top[z * this.sx + x] = top;
      }
    }
    this.glows = [];
    this.pods = [];
    for (let y = 0; y < this.sy; y += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        for (let x = 0; x < this.sx; x += 1) {
          const id = this.data[this.index(x, y, z)];
          if (id === GLOW) this.glows.push({ x, y, z, power: 1 });
          else if (id === POD) { this.glows.push({ x, y, z, power: 0.8 }); this.pods.push({ x, y, z }); }
          else if (id === CRYSTAL) this.glows.push({ x, y, z, power: 0.75 });
        }
      }
    }
  }

  /** Add or drop one glowing cell after an edit, without rescanning the grid. */
  trackGlow(x, y, z, before, after) {
    const shines = (id) => id === GLOW || id === POD || id === CRYSTAL;
    if (shines(before) && !shines(after)) {
      this.glows = this.glows.filter((g) => g.x !== x || g.y !== y || g.z !== z);
    } else if (!shines(before) && shines(after)) {
      const power = after === GLOW ? 1 : after === POD ? 0.8 : 0.75;
      this.glows.push({ x, y, z, power });
    }
  }

  /** Break a block: clear it, update glow and the column height, return what was there. */
  breakBlock(x, y, z) {
    const before = this.get(x, y, z);
    this.set(x, y, z, AIR);
    this.trackGlow(x, y, z, before, AIR);
    if (y >= this.heightAt(x, z)) {
      let top = 0;
      for (let wy = y; wy >= 0; wy -= 1) {
        const id = this.get(x, wy, z);
        if (id !== AIR && id !== WATER) { top = wy; break; }
      }
      this.top[z * this.sx + x] = top;
    }
    return before;
  }

  /** Place a block: set it, update glow and the column height, return what was there. */
  placeBlock(x, y, z, id) {
    const before = this.get(x, y, z);
    this.set(x, y, z, id);
    this.trackGlow(x, y, z, before, id);
    if (y > this.heightAt(x, z)) this.top[z * this.sx + x] = y;
    return before;
  }

  // ---------------------------------------------------------------------------------------
  // Generation
  // ---------------------------------------------------------------------------------------

  generate() {
    const surface = new Int16Array(this.sx * this.sz);
    this.carveIsland(surface);
    this.layGarden(surface);
    this.digPond(surface);
    this.refreshHeights(surface);
    const trees = this.plantTrees(surface);
    this.hidePods(trees, surface);
    this.seedCrystals(surface);
    this.rebuildLights();
    this.spawn.y = this.heightAt(Math.round(this.spawn.x), Math.round(this.spawn.z)) + 1;
  }

  /** Step 1: the floating silhouette — a wobbling rim, rolling hills and a tapering underside. */
  carveIsland(surface) {
    const { x: cx, z: cz } = this.center;
    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const dx = x - cx;
        const dz = z - cz;
        const distance = Math.hypot(dx, dz);
        const angle = Math.atan2(dz, dx);
        const wobble = (fbm2(Math.cos(angle) * 1.8 + 5.2, Math.sin(angle) * 1.8 + 2.4, 2) - 0.5) * 6;
        const edge = 24 + wobble;
        if (distance > edge) continue;

        const rolling = fbm2(x * 0.055 + 2.1, z * 0.055 + 7.7, 3);
        const bumps = noise2(x * 0.17 - 4, z * 0.17 + 9);
        let top = 15 + rolling * 9 + bumps * 2.2;
        const plateau = Math.max(0, 1 - distance / 9);
        top = top * (1 - plateau) + 24 * plateau;
        const rimFall = Math.min(1, Math.max(0, (distance - edge * 0.7) / (edge * 0.3)));
        top -= rimFall * rimFall * 7;
        const y = Math.max(11, Math.min(this.sy - 12, Math.round(top)));
        surface[z * this.sx + x] = y;

        const depth = 4 + (1 - distance / edge) ** 0.85 * 11 + bumps * 3;
        const bottom = Math.max(3, Math.round(y - depth));
        for (let wy = bottom; wy <= y; wy += 1) {
          if (wy === y) this.set(x, wy, z, GRASS);
          else if (wy > y - 4) this.set(x, wy, z, DIRT);
          else this.set(x, wy, z, STONE);
        }
      }
    }
  }

  /** Step 2: the garden — a flat lawn ringed with flagstones, the heart of every build. */
  layGarden(surface) {
    const { x: cx, z: cz } = this.center;
    let sum = 0;
    let count = 0;
    for (let x = Math.floor(cx - 3); x <= Math.ceil(cx + 3); x += 1) {
      for (let z = Math.floor(cz - 3); z <= Math.ceil(cz + 3); z += 1) {
        const y = surface[z * this.sx + x];
        if (y > 0) { sum += y; count += 1; }
      }
    }
    const ground = Math.round(sum / Math.max(1, count)) + 1;
    this.garden = { x: cx, z: cz, y: ground, radius: 4 };

    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const distance = Math.hypot(x - cx, z - cz);
        if (distance > 7) continue;
        for (let y = ground; y < this.sy; y += 1) this.set(x, y, z, AIR);
        for (let y = ground - 1; y > ground - 5; y -= 1) {
          if (this.get(x, y, z) === AIR) this.set(x, y, z, DIRT);
        }
        const flag = Math.abs(distance - 3.7) < 0.75;
        const dais = distance < 1.6;
        this.set(x, ground - 1, z, flag || dais ? STONE : GRASS);
        this.set(x, ground, z, AIR);
        surface[z * this.sx + x] = ground - 1;
      }
    }
    this.spawn = { x: cx, y: ground, z: cz + 6.5 };
    this.landmarks.push({ name: 'the garden ring', x: cx, y: ground, z: cz });
  }

  /** Step 3: a small pond west of the lawn, three blocks deep, with seed on its floor. */
  digPond(surface) {
    const { x: cx, z: cz } = this.center;
    const px = Math.round(cx - 13);
    const pz = Math.round(cz - 4);
    const pondY = surface[pz * this.sx + px];
    this.pond = { x: px, z: pz, y: pondY, radius: 4.4 };

    for (let x = px - 6; x <= px + 6; x += 1) {
      for (let z = pz - 6; z <= pz + 6; z += 1) {
        if (x < 1 || z < 1 || x >= this.sx - 1 || z >= this.sz - 1) continue;
        const distance = Math.hypot(x - px, z - pz);
        const wobble = (noise2(x * 0.6, z * 0.6) - 0.5) * 1.6;
        if (distance > 4.2 + wobble) continue;
        if (Math.hypot(x - cx, z - cz) < 8) continue;
        const bottom = pondY - 3;
        for (let y = bottom; y <= pondY + 1; y += 1) this.set(x, y, z, AIR);
        this.set(x, bottom, z, DIRT);
        for (let y = bottom + 1; y <= pondY; y += 1) this.set(x, y, z, WATER);
        surface[z * this.sx + x] = pondY;
      }
    }
  }

  /** Height queries must work before trees and pods are placed. */
  refreshHeights(surface) {
    for (let z = 0; z < this.sz; z += 1) {
      for (let x = 0; x < this.sx; x += 1) this.top[z * this.sx + x] = Math.max(0, surface[z * this.sx + x]);
    }
  }

  /** Step 4: a handful of broadleaf trees; the first one is hollow, and hides a rare seed. */
  plantTrees(surface) {
    const random = this.random;
    const { x: cx, z: cz } = this.center;
    const trees = [];
    let tries = 0;
    while (trees.length < 5 && tries < 260) {
      tries += 1;
      const x = Math.floor(3 + random() * (this.sx - 6));
      const z = Math.floor(3 + random() * (this.sz - 6));
      const y = surface[z * this.sx + x];
      if (y <= 0 || this.get(x, y, z) !== GRASS) continue;
      if (Math.hypot(x - cx, z - cz) < 10) continue;
      if (Math.hypot(x - this.pond.x, z - this.pond.z) < 8) continue;
      if (trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 6)) continue;
      trees.push({ x, z, y, hollow: trees.length === 0 });
    }
    for (const tree of trees) this.growTree(tree, random);
    return trees;
  }

  growTree(tree, random) {
    const { x, y, z } = tree;
    const trunk = 4 + Math.floor(random() * 3);
    for (let i = 1; i <= trunk; i += 1) this.set(x, y + i, z, WOOD);
    const canopy = 2.6 + random() * 0.6;
    for (let dy = -1; dy <= 3; dy += 1) {
      const radius = canopy - Math.abs(dy) * 0.55;
      const level = y + trunk + dy;
      for (let dx = -3; dx <= 3; dx += 1) {
        for (let dz = -3; dz <= 3; dz += 1) {
          if (dx * dx + dz * dz > radius * radius) continue;
          if (this.get(x + dx, level, z + dz) !== AIR) continue;
          if (dx === 0 && dz === 0 && dy < 1) continue;
          this.set(x + dx, level, z + dz, LEAVES);
        }
      }
    }
    if (tree.hollow) {
      this.set(x, y + 1, z, AIR);
      this.set(x, y + 2, z, POD);
      tree.pod = { x, y: y + 2, z };
    }
  }

  /** Step 5: six rare seed pods, each placed where exploring is the only way to find it. */
  hidePods(trees, surface) {
    const random = this.random;
    const addPod = (name, x, y, z) => {
      this.set(x, y, z, POD);
      this.pods.push({ x, y, z });
      this.landmarks.push({ name, x, y, z });
    };

    // a. In the hollow trunk of the first tree.
    const hollow = trees.find((tree) => tree.hollow);
    if (hollow?.pod) addPod('the hollow tree', hollow.pod.x, hollow.pod.y, hollow.pod.z);

    // b. At the bottom of a three-deep pit just off the lawn.
    const pitAngle = 2.7;
    const pitX = Math.round(this.garden.x + Math.cos(pitAngle) * 6.4);
    const pitZ = Math.round(this.garden.z + Math.sin(pitAngle) * 6.4);
    const pitTop = this.heightAt(pitX, pitZ);
    for (let y = pitTop; y > pitTop - 4; y -= 1) this.set(pitX, y, pitZ, AIR);
    this.set(pitX, pitTop - 4, pitZ, DIRT);
    addPod('the pit by the lawn', pitX, pitTop - 3, pitZ);

    // c. On the pond floor, under the water.
    addPod('the pond floor', this.pond.x, this.pond.y - 2, this.pond.z);

    // d. As the crown of a stone obelisk on the highest hill.
    let highest = { x: Math.round(this.garden.x), z: Math.round(this.garden.z), y: -1 };
    for (let i = 0; i < 500; i += 1) {
      const x = Math.floor(4 + random() * (this.sx - 8));
      const z = Math.floor(4 + random() * (this.sz - 8));
      const y = surface[z * this.sx + x];
      if (y <= 0) continue;
      if (Math.hypot(x - this.garden.x, z - this.garden.z) < 11) continue;
      if (y > highest.y) highest = { x, z, y };
    }
    if (highest.y > 0) {
      for (let i = 1; i <= 3; i += 1) this.set(highest.x, highest.y + i, highest.z, STONE);
      addPod('the hilltop obelisk', highest.x, highest.y + 4, highest.z);
      this.obelisk = { x: highest.x, y: highest.y, z: highest.z };
    }

    // e. Sealed inside a boulder; its cap has to be broken first.
    const bx = Math.round(this.garden.x - 15);
    const bz = Math.round(this.garden.z + 12);
    const by = this.heightAt(bx, bz);
    if (by > 0) {
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          for (let dy = 0; dy <= 2; dy += 1) {
            const shell = Math.abs(dx) === 2 || Math.abs(dz) === 2 || dy === 2;
            if (!shell) continue;
            const here = this.get(bx + dx, by + dy, bz + dz);
            if (here !== AIR && here !== GRASS && here !== DIRT) continue;
            this.set(bx + dx, by + dy, bz + dz, STONE);
          }
        }
      }
      addPod('the hollow boulder', bx, by + 1, bz);
    }

    // f. On a stone ledge running out past the rim, hanging over the clouds.
    const ledgeAngle = 0.7 + random() * 0.9;
    let rim = null;
    for (let r = 9; r < 27; r += 0.5) {
      const x = Math.round(this.garden.x + Math.cos(ledgeAngle) * r);
      const z = Math.round(this.garden.z + Math.sin(ledgeAngle) * r);
      const y = this.heightAt(x, z);
      if (y > 0 && this.get(x, y, z) === GRASS) rim = { x, z, y };
    }
    if (rim) {
      for (let step = 1; step <= 3; step += 1) {
        const x = Math.round(rim.x + Math.cos(ledgeAngle) * step);
        const z = Math.round(rim.z + Math.sin(ledgeAngle) * step);
        this.set(x, rim.y, z, STONE);
        this.set(x, rim.y + 1, z, AIR);
        this.set(x - 1, rim.y, z, STONE);
        this.set(x, rim.y, z - 1, STONE);
        if (step === 3) addPod('the rim ledge', x, rim.y + 1, z);
      }
    }
  }

  /** Step 6: dew crystals in the stone. Breaking one spills common seeds. */
  seedCrystals(surface) {
    const random = this.random;
    const { x: cx, z: cz } = this.center;
    for (let i = 0; i < 14; i += 1) {
      const x = Math.floor(cx - 18 + random() * 36);
      const z = Math.floor(cz - 18 + random() * 36);
      const top = surface[z * this.sx + x];
      if (top <= 0) continue;
      const y = Math.max(3, top - 3 - Math.floor(random() * 7));
      for (let k = 0; k < 3; k += 1) {
        const ox = Math.round((random() - 0.5) * 1.6);
        const oy = Math.round((random() - 0.5) * 1.6);
        const oz = Math.round((random() - 0.5) * 1.6);
        if (this.get(x + ox, y + oy, z + oz) === STONE) this.set(x + ox, y + oy, z + oz, CRYSTAL);
      }
    }
  }
}
