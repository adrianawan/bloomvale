// Rendering: the three.js stage the island hangs in — a gradient sky, a low warm sun, drifting
// cloud banks, far islets, flowers and grass tufts — plus one mesh per 16x16 chunk of voxels,
// the outline on the aimed cell and the particle puffs that say something just happened.
// mesher.js turns voxels into geometry; this file only puts it in the scene.
import * as THREE from 'three';
import { CRYSTAL, FOG, GRASS, POD, WORLD } from './config.js';
import { buildChunkGeometry } from './mesher.js';
import { createRandom } from './random.js';

/** A soft round sprite drawn once on a canvas, for the sun. */
function softDisc(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.55, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The sky: a big vertex-coloured dome, warm at the horizon and blue overhead. */
function addSky(scene) {
  const radius = 280;
  const geometry = new THREE.SphereGeometry(radius, 30, 20);
  const position = geometry.getAttribute('position');
  const zenith = new THREE.Color('#2c86e2');
  const horizon = new THREE.Color('#ffc086');
  const below = new THREE.Color('#67b2e0');
  const mixed = new THREE.Color();
  const colors = [];
  for (let i = 0; i < position.count; i += 1) {
    const height = position.getY(i) / radius;
    if (height >= 0) mixed.copy(horizon).lerp(zenith, Math.min(1, height ** 0.32));
    else mixed.copy(horizon).lerp(below, Math.min(1, -height * 2.4));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  })));

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softDisc('rgba(255,246,214,0.95)', 'rgba(255,214,150,0)'),
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  }));
  sun.scale.set(84, 84, 1);
  sun.position.set(-96, 44, -210);
  scene.add(sun);
}

/** Cloud banks far below and around the island, so a fall has somewhere to go. */
function addClouds(scene) {
  const random = createRandom(5251);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const shaded = new THREE.MeshBasicMaterial({ color: '#dcecf8' });
  const group = new THREE.Group();
  for (let i = 0; i < 46; i += 1) {
    const puff = new THREE.Group();
    const blobs = 2 + Math.floor(random() * 4);
    for (let b = 0; b < blobs; b += 1) {
      const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), b % 2 ? shaded : white);
      const scale = 2 + random() * 4.5;
      blob.scale.set(scale * (1 + random() * 0.8), scale * 0.62, scale * 0.9);
      blob.position.set((random() - 0.5) * 10, (random() - 0.5) * 2.2, (random() - 0.5) * 8);
      puff.add(blob);
    }
    const angle = random() * Math.PI * 2;
    const radius = 26 + random() * 150;
    puff.position.set(
      Math.cos(angle) * radius,
      -14 - random() * 34 + (random() < 0.25 ? 30 : 0),
      Math.sin(angle) * radius,
    );
    puff.rotation.y = random() * Math.PI;
    puff.userData.bob = random() * Math.PI * 2;
    group.add(puff);
  }
  scene.add(group);
  return group;
}

/** Three small islets drifting far off, so the sky does not feel empty. */
function addFarIslets(scene) {
  const stone = new THREE.MeshBasicMaterial({ color: '#8b93a5' });
  const turf = new THREE.MeshBasicMaterial({ color: '#6fae63' });
  const group = new THREE.Group();
  for (let i = 0; i < 3; i += 1) {
    const islet = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), stone);
    rock.scale.set(7, 6, 7);
    rock.position.y = -3;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(6, 5, 1.6, 9), turf);
    cap.position.y = 1.4;
    const tree = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5, 7), turf);
    tree.position.set(1.4, 5, -0.6);
    islet.add(rock, cap, tree);
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    islet.position.set(Math.cos(angle) * 92, 14 + i * 9, Math.sin(angle) * 92);
    islet.scale.setScalar(1.1 - i * 0.16);
    group.add(islet);
  }
  scene.add(group);
  return group;
}

/** Pollen motes drifting over the vale: a little life in every still frame. */
function addPollen(scene) {
  const random = createRandom(9182);
  const count = 260;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tints = [[1, 0.95, 0.66], [1, 0.8, 0.9], [0.8, 1, 0.72]];
  for (let i = 0; i < count; i += 1) {
    const angle = random() * Math.PI * 2;
    const radius = 5 + random() * 38;
    positions[i * 3] = 32 + Math.cos(angle) * radius;
    positions[i * 3 + 1] = 16 + random() * 24;
    positions[i * 3 + 2] = 32 + Math.sin(angle) * radius;
    const tint = tints[Math.floor(random() * tints.length)];
    colors[i * 3] = tint[0];
    colors[i * 3 + 1] = tint[1];
    colors[i * 3 + 2] = tint[2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const motes = new THREE.Points(geometry, new THREE.PointsMaterial({
    size: 0.14,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  motes.frustumCulled = false;
  scene.add(motes);
  return motes;
}

/** Little flowers and grass tufts over the meadow, merged into one geometry. */
function buildFlora(world) {
  const positions = [];
  const colors = [];
  const petals = [
    [1.0, 0.55, 0.72], [1.0, 0.82, 0.35], [0.85, 0.62, 1.0], [1.0, 0.66, 0.52],
  ];
  const stem = [0.3, 0.48, 0.26];
  const random = createRandom(world.seed * 17 + 3);
  let placed = 0;

  for (let attempt = 0; attempt < 5000 && placed < 340; attempt += 1) {
    const x = 1 + Math.floor(random() * (world.sx - 2));
    const z = 1 + Math.floor(random() * (world.sz - 2));
    const y = world.top[z * world.sx + x];
    if (world.get(x, y, z) !== GRASS) continue;
    if (world.get(x, y + 1, z) !== 0) continue;

    const px = x + 0.5 + (random() - 0.5) * 0.7;
    const pz = z + 0.5 + (random() - 0.5) * 0.7;
    const py = y + 1;
    const tall = 0.18 + random() * 0.22;
    const flower = random() < 0.42;
    const petal = petals[Math.floor(random() * petals.length)];
    const width = 0.07 + random() * 0.05;

    // Two crossed blades, so a tuft reads from any angle.
    for (let cross = 0; cross < 2; cross += 1) {
      const dx = cross === 0 ? width : 0;
      const dz = cross === 0 ? 0 : width;
      const quad = [
        [px - dx, py, pz - dz], [px + dx, py, pz + dz], [px + dx, py + tall, pz + dz],
        [px - dx, py, pz - dz], [px + dx, py + tall, pz + dz], [px - dx, py + tall, pz - dz],
      ];
      for (const vertex of quad) {
        positions.push(vertex[0], vertex[1], vertex[2]);
        const head = flower && vertex[1] > py + tall * 0.55;
        const tint = head ? petal : stem;
        colors.push(tint[0] * 0.95, tint[1] * 0.95, tint[2] * 0.95);
      }
    }

    if (flower) {
      const s = 0.075;
      const head = [
        [px - s, py + tall, pz], [px + s, py + tall, pz], [px, py + tall + s * 2, pz],
      ];
      for (const vertex of head) {
        positions.push(vertex[0], vertex[1], vertex[2]);
        colors.push(petal[0], petal[1], petal[2]);
      }
    }
    placed += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Motes: short-lived coloured puffs for digs, plantings, blooms and lost hearts. */
export class Particles {
  constructor(scene, max = 640) {
    this.max = max;
    this.cursor = 0;
    this.items = [];
    const positions = new Float32Array(max * 3);
    const colors = new Float32Array(max * 3);
    for (let i = 0; i < max; i += 1) positions[i * 3 + 1] = -999;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({
      size: 0.17,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  burst(x, y, z, color, count = 12, spread = 1.4, lift = 2) {
    for (let i = 0; i < count; i += 1) {
      const slot = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const life = 0.5 + Math.random() * 0.6;
      this.items[slot] = {
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + (Math.random() - 0.5) * 0.5,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * spread,
        vy: Math.random() * lift + 0.4,
        vz: (Math.random() - 0.5) * spread,
        life,
        max: life,
        color,
      };
    }
  }

  update(dt) {
    const positions = this.points.geometry.getAttribute('position');
    const colors = this.points.geometry.getAttribute('color');
    const tip = new THREE.Color();
    for (let i = 0; i < this.max; i += 1) {
      const p = this.items[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        positions.setY(i, -999);
        this.items[i] = null;
        continue;
      }
      p.vy -= 7 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      positions.setXYZ(i, p.x, p.y, p.z);
      const fade = Math.min(1, (p.life / p.max) * 1.6);
      tip.set(p.color);
      colors.setXYZ(i, tip.r * fade, tip.g * fade, tip.b * fade);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
  }
}

/** Everything the camera sees, and the chunk meshes it keeps up to date after an edit. */
export class View {
  constructor(canvas, world) {
    this.world = world;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(FOG);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(FOG, 56, 160);
    this.camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.08, 460);
    this.scene.add(this.camera);

    addSky(this.scene);
    this.clouds = addClouds(this.scene);
    this.islets = addFarIslets(this.scene);
    this.pollen = addPollen(this.scene);
    this.particles = new Particles(this.scene);

    this.chunkMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.chunkGroup = new THREE.Group();
    this.scene.add(this.chunkGroup);
    this.chunks = new Map();
    this.buildAll();

    // The wire cage on the cell under the crosshair.
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
      new THREE.LineBasicMaterial({ color: '#1b2b2f', transparent: true, opacity: 0.85 }),
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);

    this.time = 0;
  }

  /** Swap in a freshly generated island: drop the old meshes and build the new ones. */
  attachWorld(world) {
    this.world = world;
    for (const mesh of this.chunks.values()) {
      this.chunkGroup.remove(mesh);
      mesh.geometry.dispose();
    }
    this.chunks.clear();
    if (this.flora) {
      this.scene.remove(this.flora);
      this.flora.geometry.dispose();
    }
    if (this.water) {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
    }
    this.buildAll();
  }

  buildAll() {
    this.buildAllChunks();
    this.flora = new THREE.Mesh(
      buildFlora(this.world),
      new THREE.MeshBasicMaterial({ vertexColors: true }),
    );
    this.scene.add(this.flora);
    this.buildWater();
  }

  buildAllChunks() {
    const columns = Math.ceil(WORLD.sx / WORLD.chunk);
    const rows = Math.ceil(WORLD.sz / WORLD.chunk);
    for (let cx = 0; cx < columns; cx += 1) {
      for (let cz = 0; cz < rows; cz += 1) this.buildChunk(cx, cz);
    }
  }

  buildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const existing = this.chunks.get(key);
    if (existing) {
      this.chunkGroup.remove(existing);
      existing.geometry.dispose();
      this.chunks.delete(key);
    }
    const data = buildChunkGeometry(this.world, cx, cz);
    if (!data) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, this.chunkMaterial);
    this.chunkGroup.add(mesh);
    this.chunks.set(key, mesh);
  }

  /** Rebuild the slab holding a voxel, and any neighbour across a chunk seam. */
  rebuildAround(x, z) {
    const size = WORLD.chunk;
    const cx = Math.floor(x / size);
    const cz = Math.floor(z / size);
    this.buildChunk(cx, cz);
    if (x % size === 0) this.buildChunk(cx - 1, cz);
    if (x % size === size - 1) this.buildChunk(cx + 1, cz);
    if (z % size === 0) this.buildChunk(cx, cz - 1);
    if (z % size === size - 1) this.buildChunk(cx, cz + 1);
  }

  buildWater() {
    const pond = this.world.pond;
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(pond.radius + 0.35, 28),
      new THREE.MeshBasicMaterial({
        color: '#43b7e0',
        transparent: true,
        opacity: 0.62,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(pond.x + 0.5, pond.y + 1.02, pond.z + 0.5);
    this.scene.add(this.water);
  }

  /** Outline the aimed cell; seed pods and crystals glow gold so they read as worth breaking. */
  setAim(cell) {
    if (!cell) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.visible = true;
    this.highlight.position.set(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
    const precious = cell.id === POD || cell.id === CRYSTAL;
    this.highlight.material.color.set(precious ? '#ffe08a' : '#1b2b2f');
    this.highlight.material.opacity = precious ? 1 : 0.85;
  }

  update(dt) {
    this.time += dt;
    this.particles.update(dt);
    if (this.water) this.water.position.y = this.world.pond.y + 1.02 + Math.sin(this.time * 1.4) * 0.02;
    for (const puff of this.clouds.children) {
      puff.position.y += Math.sin(this.time * 0.2 + puff.userData.bob) * 0.002;
    }
    // The pollen turns slowly, so the meadow feels alive even when nothing is happening.
    this.pollen.rotation.y = this.time * 0.012;
    this.pollen.position.y = Math.sin(this.time * 0.4) * 0.5;
    // Glow-blooms breathe a little, so the light they cast feels alive.
    this.chunkMaterial.color.setScalar(1 + Math.sin(this.time * 2.1) * 0.015);
  }

  resize(width, height) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
