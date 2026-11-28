// The garden ring and the Heartbloom. Six pedestals stand around the lawn; each takes one rare
// seed and grows it into a bloom pillar. When all six have opened, the Heartbloom at the centre
// unfurls and floods the vale with light — the goal the whole island is arranged around.
import * as THREE from 'three';
import { GARDEN_SLOTS, RARE_GROW_SECONDS } from './config.js';

const SLOT_HUES = [0.93, 0.08, 0.55, 0.16, 0.72, 0.35];

export class Garden {
  constructor(world, view, sound, particles) {
    this.world = world;
    this.view = view;
    this.sound = sound;
    this.particles = particles;
    this.group = new THREE.Group();
    this.view.scene.add(this.group);
    this.slots = [];
    this.heartbloom = null;
    this.complete = false;

    this.material = {
      base: new THREE.MeshBasicMaterial({ color: '#7d8496' }),
      rim: new THREE.MeshBasicMaterial({ color: '#9aa1b2' }),
      stem: new THREE.MeshBasicMaterial({ color: '#7fc36e' }),
    };
    this.geometry = {
      petal: new THREE.ConeGeometry(0.22, 0.9, 6),
      core: new THREE.IcosahedronGeometry(0.22, 0),
    };
    this.build();
  }

  reset(world) {
    this.world = world;
    this.group.clear();
    this.heartbloom = null;
    this.complete = false;
    this.build();
  }

  /** Place the six pedestals evenly on the flagstone ring, then the dormant centre flower. */
  build() {
    const garden = this.world.garden;
    this.slots = [];
    for (let i = 0; i < GARDEN_SLOTS; i += 1) {
      const angle = -Math.PI / 2 + (i / GARDEN_SLOTS) * Math.PI * 2;
      const x = Math.round(garden.x + Math.cos(angle) * 3.7);
      const z = Math.round(garden.z + Math.sin(angle) * 3.7);
      const y = garden.y;
      const hue = SLOT_HUES[i];

      const pedestal = new THREE.Group();
      pedestal.position.set(x + 0.5, y, z + 0.5);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.26, 8), this.material.base);
      base.position.y = 0.13;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.08, 8), this.material.rim);
      rim.position.y = 0.3;
      const budMaterial = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setHSL(hue, 0.62, 0.68),
      });
      const bud = new THREE.Mesh(this.geometry.core, budMaterial);
      bud.position.y = 0.5;
      bud.scale.setScalar(0.55);

      pedestal.add(base, rim, bud);
      this.group.add(pedestal);
      this.slots.push({
        x, y, z, hue, pedestal, bud, budMaterial,
        planted: false, bloomed: false, age: 0,
        stem: null, core: null, petals: [],
        sway: i * 1.7,
      });
    }
    this.buildHeartbloom();
  }

  /** The dormant flower at the centre: a closed, dark bud until all six blooms are in. */
  buildHeartbloom() {
    const garden = this.world.garden;
    const group = new THREE.Group();
    group.position.set(garden.x + 0.5, garden.y, garden.z + 0.5);

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.2, 2.4, 7),
      new THREE.MeshBasicMaterial({ color: '#4e8a5c' }),
    );
    stem.position.y = 1.2;
    const bud = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 0),
      new THREE.MeshBasicMaterial({ color: '#77708f' }),
    );
    bud.position.y = 2.5;
    group.add(stem, bud);
    this.group.add(group);
    this.heartbloom = { group, stem, bud, petals: [], open: false };
  }

  /** The pedestal the gardener is standing next to, or -1. */
  nearestSlot(pos) {
    let best = -1;
    let bestDistance = Infinity;
    this.slots.forEach((slot, index) => {
      const distance = Math.hypot(slot.x + 0.5 - pos.x, slot.z + 0.5 - pos.z);
      if (distance < bestDistance && distance < 3.4) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  }

  /** Put a rare seed in the nearest empty pedestal; returns the slot index or -1. */
  plantRare(pos) {
    const index = this.nearestSlot(pos);
    if (index < 0) return -1;
    const slot = this.slots[index];
    if (slot.planted) return -1;

    slot.planted = true;
    slot.age = 0;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1, 6), this.material.stem);
    stem.position.y = 0.3;
    stem.scale.y = 0.3;
    const core = new THREE.Mesh(this.geometry.core, slot.budMaterial);
    core.position.y = 0.6;
    slot.pedestal.add(stem, core);
    slot.stem = stem;
    slot.core = core;

    this.particles.burst(
      slot.x + 0.5, slot.y + 0.6, slot.z + 0.5,
      new THREE.Color().setHSL(slot.hue, 0.7, 0.72).getStyle(), 14, 1.8, 2.4,
    );
    return index;
  }

  bloomedCount() {
    return this.slots.reduce((sum, slot) => sum + (slot.bloomed ? 1 : 0), 0);
  }

  update(dt, time) {
    for (const slot of this.slots) {
      slot.bud.position.y = 0.5 + Math.sin(time * 1.6 + slot.sway) * 0.04;
      slot.bud.rotation.y += dt * 0.7;
      if (!slot.planted) continue;

      slot.age += dt;
      const progress = Math.min(1, slot.age / RARE_GROW_SECONDS);
      const height = 0.4 + progress * 1.7;
      slot.stem.scale.y = height;
      slot.stem.position.y = height / 2;
      slot.core.position.y = height;
      slot.core.scale.setScalar(0.6 + progress * 0.7 + Math.sin(time * 2.2 + slot.sway) * 0.04);
      if (!slot.bloomed && slot.age >= RARE_GROW_SECONDS) this.openPillar(slot);
    }

    if (this.heartbloom && !this.heartbloom.open && this.bloomedCount() === GARDEN_SLOTS) {
      this.openHeartbloom();
    }
    if (this.heartbloom?.open) {
      const heart = this.heartbloom;
      heart.group.rotation.y += dt * 0.35;
      heart.bud.scale.setScalar(1 + Math.sin(time * 1.8) * 0.05);
      heart.petals.forEach((petal, i) => {
        petal.rotation.z = petal.userData.tilt + Math.sin(time * 1.4 + i) * 0.06;
      });
    }
  }

  openPillar(slot) {
    slot.bloomed = true;
    const color = new THREE.Color().setHSL(slot.hue, 0.68, 0.7);
    const height = slot.core.position.y;
    for (let i = 0; i < 5; i += 1) {
      const petal = new THREE.Mesh(this.geometry.petal, new THREE.MeshBasicMaterial({ color }));
      const angle = (i / 5) * Math.PI * 2;
      petal.position.set(Math.cos(angle) * 0.24, height, Math.sin(angle) * 0.24);
      petal.rotation.z = Math.cos(angle) * 0.9;
      petal.rotation.x = Math.sin(angle) * 0.9;
      slot.pedestal.add(petal);
      slot.petals.push(petal);
    }
    this.sound.bloom();
    this.particles.burst(slot.x + 0.5, slot.y + height, slot.z + 0.5, color.getStyle(), 22, 2.4, 3.2);
  }

  openHeartbloom() {
    const heart = this.heartbloom;
    if (!heart) return;
    heart.open = true;
    heart.bud.material.color.set('#fff1bf');
    heart.bud.scale.setScalar(1.5);
    heart.bud.position.y = 2.9;

    const tints = ['#ff9ec4', '#ffd76a', '#ffc2d8', '#ffe9a8'];
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const petal = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 1.5, 5),
        new THREE.MeshBasicMaterial({ color: tints[i % tints.length] }),
      );
      petal.position.set(Math.cos(angle) * 0.55, 2.9, Math.sin(angle) * 0.55);
      petal.rotation.z = Math.cos(angle) * 1.15;
      petal.rotation.x = -Math.sin(angle) * 1.15;
      petal.userData.tilt = petal.rotation.z;
      heart.group.add(petal);
      heart.petals.push(petal);
    }

    // The bloom really is a light source: cells at the heart brighten everything nearby.
    const garden = this.world.garden;
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2;
      this.world.glows.push({
        x: Math.round(garden.x + Math.cos(angle) * 2),
        y: garden.y + 3,
        z: Math.round(garden.z + Math.sin(angle) * 2),
        power: 1.4,
      });
    }
    this.view.buildAllChunks();
    this.sound.win();
    this.complete = true;
    this.particles.burst(garden.x + 0.5, garden.y + 3, garden.z + 0.5, '#ffe6a8', 60, 5, 6);
  }
}
