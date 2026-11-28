// The island itself: a seeded voxel grid, the floating-garden terrain generator (hills, pond,
// trees, the garden ring, six hidden seed pods, crystals) and fast block queries for the rest
// of the game. Nothing here draws; world.js only decides what grows where.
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
    this.obelisk = null;
    this.spawn = { x: this.sx / 2, y: 30, z: this.sz / 2 };
    this.garden = { x: this.sx / 2, z: this.sz / 2, y: 30, radius: 4 };
    this.pond = { x: 0, z: 0, y: 0, radius: 4.5 };
    this.random = createRandom(seed);
    this.generate();
  }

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

  /** The highest block of a column, for light and for placing things on the ground. */
  heightAt(x, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return 0;
    return this.top[z * this.sx + x];
  }

  /** Brightness of a cell: open sky above, plus any nearby glow-bloom. */
  lightAt(x, y, z) {
    const column = this.top[z * this.sx + x] ?? 0;
    let light = y >= column ? 1 : Math.max(0.4, 1 - (column - y) * 0.07);
    for (const glow of this.glows) {
      const dx = glow.x - x;
      const dy = glow.y - y;
      const dz = glow.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 36) continue;
      const fall = 1 - Math.sqrt(d2) / 6;
      light += glow.power * fall * fall * 1.5;
    }
    return Math.min(1.65, light);
  }

  /** Rebuild the sky heights and the list of glowing cells (pods, crystals, glow-blooms). */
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

  /** Add or remove one glowing cell after an edit, without a full rescan. */
  trackGlow(x, y, z, before, after) {
    const glowing = (id) => id === GLOW || id === POD || id === CRYSTAL;
    if (glowing(before) && !glowing(after)) {
      this.glows = this.glows.filter((g) => g.x !== x || g.y !== y || g.z !== z);
    } else if (!glowing(before) && glowing(after)) {
      const power = after === GLOW ? 1 : after === POD ? 0.8 : 0.75;
      this.glows.push({ x, y, z, power });
    }
  }

  // ---------------------------------------------------------------------------------------
  // Generation
  // ---------------------------------------------------------------------------------------

  generate() {
    const rnd = this.random;
    const cx = (this.sx - 1) / 2;
    const cz = (this.sz - 1) / 2;
    this.center = { x: cx, z: cz };
    const surface = new Int16Array(this.sx * this.sz);

    // 1. The island silhouette: a wobbling rim, rolling hills, a raised garden in the middle
    //    and a rocky underside that tapers to a point.
    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const dx = x - cx;
        const dz = z - cz;
        const d = Math.hypot(dx, dz);
        const ang = Math.atan2(dz, dx);
        const rimWobble = (fbm2(Math.cos(ang) * 1.8 + 5.2, Math.sin(ang) * 1.8 + 2.4, 2) - 0.5) * 6;
        const edge = 24 + rimWobble;
        if (d > edge) continue;

        const rolling = fbm2(x * 0.055 + 2.1, z * 0.055 + 7.7, 3);
        const bumps = noise2(x * 0.17 - 4, z * 0.17 + 9);
        let top = 15 + rolling * 9 + bumps * 2.2;
        const plateau = Math.max(0, 1 - d / 9);
        top = top * (1 - plateau) + 24 * plateau;
        const fall = Math.min(1, Math.max(0, (d - edge * 0.7) / (edge * 0.3)));
        top -= fall * fall * 7;
        const y = Math.max(11, Math.min(this.sy - 12, Math.round(top)));
        surface[z * this.sx + x] = y;

        const depth = 4 + Math.pow(1 - d / edge, 0.85) * 11 + bumps * 3;
        const bottom = Math.max(3, Math.round(y - depth));
        for (let wy = bottom; wy <= y; wy += 1) {
          let id = STONE;
          if (wy === y) id = GRASS;
          else if (wy > y - 4) id = DIRT;
          this.set(x, wy, z, id);
        }
      }
    }

    // 2. The garden: a flat lawn in the middle of the isle, with a ring of flagstones.
    let gardenSum = 0;
    let gardenCount = 0;
    for (let x = Math.floor(cx - 3); x <= Math.ceil(cx + 3); x += 1) {
      for (let z = Math.floor(cz - 3); z <= Math.ceil(cz + 3); z += 1) {
        const y = surface[z * this.sx + x];
        if (y > 0) { gardenSum += y; gardenCount += 1; }
      }
    }
    const gy = Math.round(gardenSum / Math.max(1, gardenCount)) + 1;
    this.garden = { x: cx, z: cz, y: gy, radius: 4 };
    for (let x = 0; x < this.sx; x += 1) {
      for (let z = 0; z < this.sz; z += 1) {
        const d = Math.hypot(x - cx, z - cz);
        if (d > 7) continue;
        for (let y = gy; y < this.sy; y += 1) this.set(x, y, z, AIR);
        for (let y = gy - 1; y > gy - 5; y -= 1) {
          if (this.get(x, y, z) === AIR) this.set(x, y, z, DIRT);
        }
        const ring = Math.abs(d - 3.7) < 0.75;
        const dais = d < 1.6;
        this.set(x, gy - 1, z, ring || dais ? STONE : GRASS);
        this.set(x, gy, z, AIR);
        surface[z * this.sx + x] = gy - 1;
      }
    }
    this.spawn = { x: cx, y: gy, z: cz + 6.5 };

    // 3. A small pond west of the garden, with water deep enough to swim in.
    const px = Math.round(cx - 13);
    const pz = Math.round(cz - 4);
    const pondY = surface[pz * this.sx + px];
    this.pond = { x: px, z: pz, y: pondY, radius: 4.4 };
    for (let x = px - 6; x <= px + 6; x += 1) {
      for (let z = pz - 6; z <= pz + 6; z += 1) {
        if (x < 1 || z < 1 || x >= this.sx - 1 || z >= this.sz - 1) continue;
        const d = Math.hypot(x - px, z - pz);
        const wob = (noise2(x * 0.6, z * 0.6) - 0.5) * 1.6;
        if (d > 4.2 + wob) continue;
        if (Math.hypot(x - cx, z - cz) < 8) continue;
        const bottom = pondY - 3;
        for (let y = bottom; y <= pondY + 1; y += 1) this.set(x, y, z, AIR);
        this.set(x, bottom, z, DIRT);
        for (let y = bottom + 1; y <= pondY; y += 1) this.set(x, y, z, WATER);
        surface[z * this.sx + x] = pondY;
      }
    }

    // Height queries work from here on; rebuildLights refreshes them again after the trees.
    for (let z = 0; z < this.sz; z += 1) {
      for (let x = 0; x < this.sx; x += 1) this.top[z * this.sx + x] = Math.max(0, surface[z * this.sx + x]);
    }

    // 4. Trees, one of them hollow: its trunk hides a rare seed.
    const trees = [];
    let tries = 0;
    while (trees.length < 5 && tries < 260) {
      tries += 1;
      const x = Math.floor(3 + rnd() * (this.sx - 6));
      const z = Math.floor(3 + rnd() * (this.sz - 6));
      const y = surface[z * this.sx + x];
      if (y <= 0 || this.get(x, y, z) !== GRASS) continue;
      if (Math.hypot(x - cx, z - cz) < 10) continue;
      if (Math.hypot(x - px, z - pz) < 8) continue;
      if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 6)) continue;
      trees.push({ x, z, y, hollow: trees.length === 0 });
    }
    for (const tree of trees) this.growTree(tree, rnd);

    // 5. Six rare seed pods, each somewhere worth exploring.
    this.placePods(trees, surface, rnd);

    // 6. Dew crystals in the stone: breaking one spills a seed or two.
    for (let i = 0; i < 14; i += 1) {
      const x = Math.floor(cx - 18 + rnd() * 36);
      const z = Math.floor(cz - 18 + rnd() * 36);
      const top = surface[z * this.sx + x];
      if (top <= 0) continue;
      const y = Math.max(3, top - 3 - Math.floor(rnd() * 7));
      for (let k = 0; k < 3; k += 1) {
        const ox = Math.round((rnd() - 0.5) * 1.6);
        const oy = Math.round((rnd() - 0.5) * 1.6);
        const oz = Math.round((rnd() - 0.5) * 1.6);
        if (this.get(x + ox, y + oy, z + oz) === STONE) this.set(x + ox, y + oy, z + oz, CRYSTAL);
      }
    }

    this.rebuildLights();
    this.spawn.y = this.heightAt(Math.round(this.spawn.x), Math.round(this.spawn.z)) + 1;
  }

  growTree(tree, rnd) {
    const { x, y, z } = tree;
    const trunk = 4 + Math.floor(rnd() * 3);
    for (let i = 1; i <= trunk; i += 1) this.set(x, y + i, z, WOOD);
    const canopy = 2.6 + rnd() * 0.6;
    for (let dy = -1; dy <= 3; dy += 1) {
      const r = canopy - Math.abs(dy) * 0.55;
      const yy = y + trunk + dy;
      for (let dx = -3; dx <= 3; dx += 1) {
        for (let dz = -3; dz <= 3; dz += 1) {
          if (dx * dx + dz * dz > r * r) continue;
          if (this.get(x + dx, yy, z + dz) !== AIR) continue;
          if (dx === 0 && dz === 0 && dy < 1) continue;
          this.set(x + dx, yy, z + dz, LEAVES);
        }
      }
    }
    if (tree.hollow) {
      this.set(x, y + 1, z, AIR);
      this.set(x, y + 2, z, POD);
      tree.pod = { x, y: y + 2, z };
    }
  }

  placePods(trees, surface, rnd) {
    const addPod = (x, y, z) => {
      this.set(x, y, z, POD);
      this.pods.push({ x, y, z });
    };

    // a. The hollow tree.
    const hollow = trees.find((t) => t.hollow);
    if (hollow && hollow.pod) addPod(hollow.pod.x, hollow.pod.y, hollow.pod.z);

    // b. A pit just off the garden lawn: dig three down and the pod is at the bottom.
    const pitAngle = 2.7;
    const pitX = Math.round(this.garden.x + Math.cos(pitAngle) * 6.4);
    const pitZ = Math.round(this.garden.z + Math.sin(pitAngle) * 6.4);
    const pitTop = this.heightAt(pitX, pitZ);
    for (let y = pitTop; y > pitTop - 4; y -= 1) this.set(pitX, y, pitZ, AIR);
    this.set(pitX, pitTop - 4, pitZ, DIRT);
    addPod(pitX, pitTop - 3, pitZ);

    // c. The pond floor.
    const pondX = this.pond.x;
    const pondZ = this.pond.z;
    const pondBottom = this.pond.y - 3;
    addPod(pondX, pondBottom + 1, pondZ);

    // d. A stone obelisk on the highest hill, with a pod as its crown.
    let best = { x: Math.round(this.garden.x), z: Math.round(this.garden.z), y: -1 };
    for (let i = 0; i < 500; i += 1) {
      const x = Math.floor(4 + rnd() * (this.sx - 8));
      const z = Math.floor(4 + rnd() * (this.sz - 8));
      const y = surface[z * this.sx + x];
      if (y <= 0) continue;
      if (Math.hypot(x - this.garden.x, z - this.garden.z) < 11) continue;
      if (y > best.y) best = { x, z, y };
    }
    if (best.y > 0) {
      for (let i = 1; i <= 3; i += 1) this.set(best.x, best.y + i, best.z, STONE);
      addPod(best.x, best.y + 4, best.z);
      this.obelisk = { x: best.x, y: best.y, z: best.z };
    }

    // e. A boulder in the southeast, hollow under its cap.
    const bx = Math.round(this.garden.x - 15);
    const bz = Math.round(this.garden.z + 12);
    const by = this.heightAt(bx, bz);
    if (by > 0) {
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          for (let dy = 0; dy <= 2; dy += 1) {
            const shell = Math.abs(dx) === 2 || Math.abs(dz) === 2 || dy === 2;
            const x = bx + dx;
            const y = by + dy;
            const z = bz + dz;
            const here = this.get(x, y, z);
            if (here !== AIR && here !== GRASS && here !== DIRT) continue;
            if (shell) this.set(x, y, z, STONE);
          }
        }
      }
      addPod(bx, by + 1, bz);
    }

    // f. A stone ledge running out past the rim, its pod hanging over the clouds.
    const ledgeAngle = 0.7 + rnd() * 0.9;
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
        if (step === 3) addPod(x, rim.y + 1, z);
      }
    }
  }

  /** Break a block: clear it and keep the light bookkeeping honest. */
  breakBlock(x, y, z) {
    const before = this.get(x, y, z);
    this.set(x, y, z, AIR);
    this.trackGlow(x, y, z, before, AIR);
    if (y >= this.heightAt(x, z)) {
      let newTop = 0;
      for (let wy = y; wy >= 0; wy -= 1) {
        const id = this.get(x, wy, z);
        if (id !== AIR && id !== WATER) { newTop = wy; break; }
      }
      this.top[z * this.sx + x] = newTop;
    }
    return before;
  }

  /** Place a block: set it and keep the light bookkeeping honest. */
  placeBlock(x, y, z, id) {
    const before = this.get(x, y, z);
    this.set(x, y, z, id);
    this.trackGlow(x, y, z, before, id);
    if (y > this.heightAt(x, z)) this.top[z * this.sx + x] = y;
    return before;
  }
}
