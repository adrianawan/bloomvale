// The twist: planted seeds are living blocks. A seed sits in a cell and grows through visible
// stages for twenty seconds; vine seeds braid upward into a climbable column, glow seeds light
// the dark, stonefruit seeds set heavy and still, and cloud seeds settle into a block that keeps
// drifting up. Growing blocks is slower than stacking them, but it is the only way to get the
// blocks that actually change how the island can be built.
import * as THREE from 'three';
import {
  AIR, CLOUD, SEEDS, SEED_GROW_SECONDS, VINE, WORLD,
} from './config.js';

const MAX_PLANTS = 90;

export class SeedField {
  constructor(world, view, sound, particles) {
    this.world = world;
    this.view = view;
    this.sound = sound;
    this.particles = particles;
    this.plants = [];
    this.drifting = new Map();
    this.geometries = {
      stem: new THREE.CylinderGeometry(0.07, 0.11, 1, 5),
      bud: new THREE.IcosahedronGeometry(0.24, 0),
      leaf: new THREE.IcosahedronGeometry(0.12, 0),
    };
    this.stemMaterial = new THREE.MeshBasicMaterial({ color: '#6fae5e' });
    this.leafMaterial = new THREE.MeshBasicMaterial({ color: '#8fd07a' });
    this.budMaterials = {};
    for (const key of Object.keys(SEEDS)) {
      this.budMaterials[key] = new THREE.MeshBasicMaterial({ color: SEEDS[key].color });
    }
  }

  reset(world) {
    for (const plant of this.plants) this.view.scene.remove(plant.group);
    this.plants = [];
    this.drifting.clear();
    this.world = world;
  }

  /** Can a seed take root in this cell? It needs air and something to root against. */
  canPlant(x, y, z) {
    if (this.world.get(x, y, z) !== AIR) return false;
    return this.world.isSolid(x, y - 1, z)
      || this.world.isSolid(x, y + 1, z)
      || this.world.isSolid(x + 1, y, z)
      || this.world.isSolid(x - 1, y, z)
      || this.world.isSolid(x, y, z + 1)
      || this.world.isSolid(x, y, z - 1);
  }

  /** Plant a seed in a cell. Returns false when the cell is not free ground. */
  plant(type, x, y, z) {
    if (!SEEDS[type] || this.plants.length >= MAX_PLANTS) return false;
    if (!this.canPlant(x, y, z)) return false;
    const group = new THREE.Group();
    group.position.set(x + 0.5, y + 0.02, z + 0.5);
    const stem = new THREE.Mesh(this.geometries.stem, this.stemMaterial);
    stem.position.y = 0.15;
    stem.scale.y = 0.3;
    const bud = new THREE.Mesh(this.geometries.bud, this.budMaterials[type]);
    bud.position.y = 0.3;
    bud.scale.setScalar(0.55);
    const leaf = new THREE.Mesh(this.geometries.leaf, this.leafMaterial);
    leaf.position.set(0.16, 0.2, 0);
    leaf.scale.set(1, 0.45, 1.4);
    group.add(stem, bud, leaf);
    this.view.scene.add(group);
    this.plants.push({
      type, x, y, z, age: 0, group, stem, bud, leaf, placed: 0,
      seed: Math.random() * 0.24,
    });
    return true;
  }

  /** How grown a planting is, 0 to 3, for the stem and bud sizes. */
  stageOf(plant) {
    const t = plant.age / SEED_GROW_SECONDS;
    if (t < 0.28) return 0;
    if (t < 0.55) return 1;
    if (t < 0.8) return 2;
    return 3;
  }

  blockFor(type) {
    return SEEDS[type].grows;
  }

  /** Grow every planting a little; finish the ones that have come due. */
  update(dt) {
    this.updateDrift(dt);
    const finished = [];
    for (const plant of this.plants) {
      plant.age += dt;
      const t = Math.min(1, plant.age / SEED_GROW_SECONDS);
      const stage = this.stageOf(plant);
      const height = 0.32 + stage * 0.38 + t * 0.18;
      plant.stem.scale.y = height;
      plant.stem.position.y = height / 2;
      plant.bud.position.y = height + 0.06;
      plant.bud.scale.setScalar(0.5 + stage * 0.38 + Math.sin(plant.age * 2.4 + plant.seed * 9) * 0.03);
      plant.leaf.position.y = height * 0.62;
      plant.leaf.rotation.z = Math.sin(plant.age * 1.7 + plant.seed) * 0.25;
      plant.group.rotation.y = plant.seed * 0.6;

      if (plant.type === 'vine') {
        // A vine seed braids upward, one block at a time: a ladder you grow.
        const steps = [0.08, 0.34, 0.58, 0.82];
        for (let i = plant.placed; i < steps.length; i += 1) {
          if (t < steps[i]) break;
          const by = plant.y + i;
          if (this.world.get(plant.x, by, plant.z) === AIR) {
            this.world.placeBlock(plant.x, by, plant.z, VINE);
            this.view.rebuildAround(plant.x, plant.z);
            this.particles.burst(plant.x + 0.5, by + 0.5, plant.z + 0.5, SEEDS.vine.color, 3, 0.6, 1);
          }
          plant.placed = i + 1;
        }
      }

      if (plant.age >= SEED_GROW_SECONDS) finished.push(plant);
    }

    for (const plant of finished) this.finish(plant);
  }

  finish(plant) {
    this.view.scene.remove(plant.group);
    const index = this.plants.indexOf(plant);
    if (index >= 0) this.plants.splice(index, 1);
    const id = this.blockFor(plant.type);
    if (plant.type !== 'vine' && this.world.get(plant.x, plant.y, plant.z) === AIR) {
      this.world.placeBlock(plant.x, plant.y, plant.z, id);
      this.view.rebuildAround(plant.x, plant.z);
    }
    if (id === CLOUD) this.trackDrift(plant.x, plant.y, plant.z);
    this.sound.grow();
    this.particles.burst(plant.x + 0.5, plant.y + 1, plant.z + 0.5, SEEDS[plant.type].color, 16, 2.2, 2.6);
  }

  trackDrift(x, y, z) {
    this.drifting.set(`${x},${y},${z}`, { x, y, z, t: 0, home: y });
  }

  /** Cloud blocks keep floating upward, a block every few seconds, if nothing is above them. */
  updateDrift(dt) {
    for (const [key, cloud] of this.drifting) {
      cloud.t += dt;
      if (cloud.t < 3.6) continue;
      cloud.t = 0;
      if (cloud.y >= WORLD.sy - 3 || cloud.y - cloud.home > 9) continue;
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
}
