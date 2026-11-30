// The twist, alive: a sown seed is a growing block. It sprouts through four visible stages for
// twenty seconds, then becomes the block it was always going to be. Vine seeds braid upward one
// block at a time into a climbable ladder; glow seeds light the dark; stonefruit sets heavy and
// still; cloud seeds settle into a block that keeps drifting upward. Growing is slower than
// stacking, but it is the only way to get the blocks that change what the island can be.
import * as THREE from 'three';
import {
  AIR, CLOUD, SEEDS, SEED_GROW_SECONDS, SEED_STAGES, VINE, WORLD,
} from './config.js';

const MAX_PLANTS = 90;
const DRIFT_SECONDS = 3.6;
const DRIFT_LIMIT = 9;

export class SeedField {
  constructor(world, view, sound, particles, onGrow = null) {
    this.world = world;
    this.view = view;
    this.sound = sound;
    this.particles = particles;
    this.onGrow = onGrow;
    this.plants = [];
    this.drifting = new Map();

    this.geometry = {
      stem: new THREE.CylinderGeometry(0.09, 0.13, 1, 6),
      bud: new THREE.IcosahedronGeometry(0.2, 0),
      leaf: new THREE.IcosahedronGeometry(0.12, 0),
      ghost: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.94, 0.94, 0.94)),
      ghostBox: new THREE.BoxGeometry(0.92, 0.92, 0.92),
    };
    this.material = {
      stem: new THREE.MeshBasicMaterial({ color: '#6fae5e' }),
      leaf: new THREE.MeshBasicMaterial({ color: '#8fd07a' }),
    };
    this.budMaterial = {};
    for (const type of Object.keys(SEEDS)) {
      this.budMaterial[type] = new THREE.MeshBasicMaterial({ color: SEEDS[type].color });
    }
  }

  reset(world) {
    for (const plant of this.plants) this.view.scene.remove(plant.group);
    this.plants = [];
    this.drifting.clear();
    this.world = world;
  }

  /** A seed takes root in open air beside or on top of something solid. */
  canPlant(x, y, z) {
    if (this.world.get(x, y, z) !== AIR) return false;
    return this.world.isSolid(x, y - 1, z)
      || this.world.isSolid(x, y + 1, z)
      || this.world.isSolid(x + 1, y, z)
      || this.world.isSolid(x - 1, y, z)
      || this.world.isSolid(x, y, z + 1)
      || this.world.isSolid(x, y, z - 1);
  }

  /** Sow a seed in a cell. Returns the new sprout, or null when the cell cannot take it. */
  plant(type, x, y, z) {
    if (!SEEDS[type] || this.plants.length >= MAX_PLANTS) return null;
    if (!this.canPlant(x, y, z)) return null;

    const group = new THREE.Group();
    group.position.set(x + 0.5, y + 0.02, z + 0.5);
    const stem = new THREE.Mesh(this.geometry.stem, this.material.stem);
    stem.position.y = 0.15;
    stem.scale.y = 0.3;
    const bud = new THREE.Mesh(this.geometry.bud, this.budMaterial[type]);
    bud.position.y = 0.3;
    bud.scale.setScalar(0.55);
    const leaves = [];
    for (let i = 0; i < 3; i += 1) {
      const leaf = new THREE.Mesh(this.geometry.leaf, this.material.leaf);
      leaf.scale.set(1, 0.42, 1.5);
      leaves.push(leaf);
      group.add(leaf);
    }
    // A faint cage the exact size of the finished block: the seed grows into that cube.
    const ghostBox = new THREE.Mesh(this.geometry.ghostBox, new THREE.MeshBasicMaterial({
      color: SEEDS[type].color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }));
    ghostBox.position.y = 0.5;
    const ghost = new THREE.LineSegments(this.geometry.ghost, new THREE.LineBasicMaterial({
      color: SEEDS[type].color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }));
    ghost.position.y = 0.5;
    ghost.scale.setScalar(1.012);
    group.add(stem, bud, ...leaves, ghostBox, ghost);
    this.view.scene.add(group);

    const plant = {
      type,
      x,
      y,
      z,
      age: 0,
      stage: 0,
      planted: 0,
      group,
      stem,
      bud,
      leaves,
      ghost,
      ghostBox,
      sway: Math.random() * 0.24,
    };
    this.plants.push(plant);
    return plant;
  }

  /** How grown a planting is, 0 to 3, for the sprout's size. */
  stageOf(plant) {
    const progress = plant.age / SEED_GROW_SECONDS;
    let stage = 0;
    for (let i = 0; i < SEED_STAGES.length; i += 1) {
      if (progress >= SEED_STAGES[i]) stage = i;
    }
    return stage;
  }

  /** Grow every planting a little; finish the ones that have come due. */
  update(dt) {
    this.updateDrift(dt);
    const ripened = [];

    for (const plant of this.plants) {
      plant.age += dt;
      const progress = Math.min(1, plant.age / SEED_GROW_SECONDS);
      const stage = this.stageOf(plant);
      const height = 0.38 + stage * 0.55 + progress * 0.28;

      plant.stem.scale.y = height;
      plant.stem.position.y = height / 2;
      plant.bud.position.y = height + 0.02;
      plant.bud.scale.setScalar(0.42 + stage * 0.18 + Math.sin(plant.age * 2.4 + plant.sway * 9) * 0.03);
      plant.leaves.forEach((leaf, i) => {
        const turn = plant.sway * 5 + i * 2.1 + plant.age * 0.35;
        leaf.position.set(Math.cos(turn) * 0.14, height * (0.45 + i * 0.16), Math.sin(turn) * 0.14);
        leaf.rotation.set(0, -turn, Math.sin(plant.age * 1.7 + i) * 0.3);
      });
      // The cube sharpens as the seed ripens, so you can see the block coming.
      plant.ghostBox.material.opacity = progress * progress * 0.2;
      plant.ghost.material.opacity = Math.min(0.9, progress * progress * 1.3);
      plant.group.rotation.y = plant.sway * 0.6;

      // A visible pulse at every stage: the player should be able to see it happen.
      if (stage !== plant.stage) {
        plant.stage = stage;
        this.particles.burst(
          plant.x + 0.5, plant.y + height, plant.z + 0.5, SEEDS[plant.type].color, 5, 0.8, 1.2,
        );
        this.sound.sprout(stage);
      }

      if (plant.type === 'vine') this.braid(plant, progress);
      if (plant.age >= SEED_GROW_SECONDS) ripened.push(plant);
    }

    for (const plant of ripened) this.ripen(plant);
  }

  /** A vine seed braids upward one block at a time: a ladder the player grows themselves. */
  braid(plant, progress) {
    const beats = [0.08, 0.34, 0.58, 0.82];
    for (let i = plant.planted; i < beats.length; i += 1) {
      if (progress < beats[i]) break;
      const y = plant.y + i;
      if (this.world.get(plant.x, y, plant.z) === AIR) {
        this.world.placeBlock(plant.x, y, plant.z, VINE);
        this.view.rebuildAround(plant.x, plant.z);
        this.particles.burst(plant.x + 0.5, y + 0.5, plant.z + 0.5, SEEDS.vine.color, 3, 0.6, 1);
      }
      plant.planted = i + 1;
    }
  }

  /** The seed is done: swap the sprout for the real block. */
  ripen(plant) {
    this.view.scene.remove(plant.group);
    const index = this.plants.indexOf(plant);
    if (index >= 0) this.plants.splice(index, 1);

    const block = SEEDS[plant.type].grows;
    if (plant.type !== 'vine' && this.world.get(plant.x, plant.y, plant.z) === AIR) {
      this.world.placeBlock(plant.x, plant.y, plant.z, block);
      this.view.rebuildAround(plant.x, plant.z);
    }
    if (block === CLOUD) this.watchDrift(plant.x, plant.y, plant.z);

    this.sound.grow();
    this.particles.burst(
      plant.x + 0.5, plant.y + 1, plant.z + 0.5, SEEDS[plant.type].color, 16, 2.2, 2.6,
    );
    if (this.onGrow) this.onGrow(plant.type, plant.x, plant.y, plant.z);
  }

  watchDrift(x, y, z) {
    this.drifting.set(`${x},${y},${z}`, { x, y, z, t: 0, home: y });
    return this.drifting.get(`${x},${y},${z}`);
  }

  /** Cloud blocks keep floating upward, a block at a time, until something stops them. */
  updateDrift(dt) {
    for (const [key, cloud] of this.drifting) {
      cloud.t += dt;
      if (cloud.t < DRIFT_SECONDS) continue;
      cloud.t = 0;
      if (cloud.y >= WORLD.sy - 3 || cloud.y - cloud.home > DRIFT_LIMIT) {
        this.drifting.delete(key);
        continue;
      }
      if (this.world.get(cloud.x, cloud.y, cloud.z) !== CLOUD) {
        this.drifting.delete(key);
        continue;
      }
      if (this.world.get(cloud.x, cloud.y + 1, cloud.z) !== AIR) continue;

      this.world.breakBlock(cloud.x, cloud.y, cloud.z);
      this.world.placeBlock(cloud.x, cloud.y + 1, cloud.z, CLOUD);
      this.view.rebuildAround(cloud.x, cloud.z);
      this.drifting.delete(key);
      cloud.y += 1;
      this.drifting.set(`${cloud.x},${cloud.y},${cloud.z}`, cloud);
      this.particles.burst(cloud.x + 0.5, cloud.y + 0.2, cloud.z + 0.5, '#eaf6ff', 3, 0.5, 0.6);
    }
  }

  /** How many seeds are still visibly growing, for the HUD. */
  growingCount() {
    return this.plants.length;
  }
}
