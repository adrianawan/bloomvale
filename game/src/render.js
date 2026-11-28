// Rendering: the three.js stage the island hangs in (sky dome, drifting cloud banks, water,
// flowers, far islets), one mesh per 16x16 chunk of voxels, the aimed-cell outline and the
// particle puffs that say something just happened. mesher.js does the voxel work.
import * as THREE from 'three';
import { FOG, GRASS, WORLD } from './config.js';
import { buildChunkGeometry } from './mesher.js';
import { createRandom } from './random.js';

/** A soft round sprite texture for the sun, drawn once on a canvas. */
function softDisc(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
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

/** The sky: a big gradient dome plus a warm sun low over the rim of the isle. */
function buildSky(scene) {
  const geometry = new THREE.SphereGeometry(280, 30, 20);
  const colors = [];
  const position = geometry.getAttribute('position');
  const top = new THREE.Color('#2375cc');
  const horizon = new THREE.Color('#ffc78d');
  const below = new THREE.Color('#74b3dc');
  const mixed = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i) / 280;
    if (y >= 0) mixed.copy(horizon).lerp(top, Math.min(1, Math.pow(y, 0.32)));
    else mixed.copy(horizon).lerp(below, Math.min(1, -y * 2.4));
    colors.push(mixed.r, mixed.g, mixed.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false,
  })));

  const sun = new THREE.Sprite(new THREE.SpriteMaterial({
    map: softDisc('rgba(255,246,214,0.95)', 'rgba(255,214,150,0)'),
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  }));
  sun.scale.set(80, 80, 1);
  sun.position.set(-96, 44, -210);
  scene.add(sun);
}

/** Cloud banks far below and around the island, so the fall has somewhere to go. */
function buildClouds(scene) {
  const random = createRandom(5251);
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const shaded = new THREE.MeshBasicMaterial({ color: '#dcecf8' });
  const group = new THREE.Group();
  for (let i = 0; i < 46; i += 1) {
    const puff = new THREE.Group();
    const blobs = 2 + Math.floor(random() * 4);
    for (let b = 0; b < blobs; b += 1) {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), b % 2 ? shaded : white);
      const s = 2 + random() * 4.5;
      mesh.scale.set(s * (1 + random() * 0.8), s * 0.62, s * 0.9);
      mesh.position.set((random() - 0.5) * 10, (random() - 0.5) * 2.2, (random() - 0.5) * 8);
      puff.add(mesh);
    }
    const angle = random() * Math.PI * 2;
    const radius = 26 + random() * 150;
    puff.position.set(
      Math.cos(angle) * radius,
      -14 - random() * 34 + (random() < 0.25 ? 30 : 0),
      Math.sin(angle) * radius,
    );
    puff.rotation.y = random() * Math.PI;
    group.add(puff);
    puff.userData.drift = 0.15 + random() * 0.4;
  }
  scene.add(group);
  return group;
}

/** Three little islets drifting far off, so the sky does not feel empty. */
function buildFarIslets(scene) {
  const random = createRandom(881);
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

/** Little flowers and grass tufts over the meadow, merged into one geometry. */
function buildFlora(world) {
  const positions = [];
  const colors = [];
  const petals = [[1.0, 0.72, 0.82], [1.0, 0.94, 0.62], [0.93, 0.82, 1.0], [1.0, 0.86, 0.7], [0.96, 0.98, 1.0]];
  const random = createRandom(world.seed * 17 + 3);
  let placed = 0;
  for (let attempt = 0; attempt < 5000 && placed < 460; attempt += 1) {
    const x = 1 + Math.floor(random() * (world.sx - 2));
    const z = 1 + Math.floor(random() * (world.sz - 2));
    const y = world.top[z * world.sx + x];
    if (world.get(x, y, z) !== GRASS) continue;
    if (world.get(x, y + 1, z) !== 0) continue;
    const px = x + 0.5 + (random() - 0.5) * 0.7;
    const pz = z + 0.5 + (random() - 0.5) * 0.7;
    const py = y + 1;
    const tall = 0.22 + random() * 0.3;
    const isFlower = random() < 0.5;
    const petal = petals[Math.floor(random() * petals.length)];
    const stem = [0.32, 0.52, 0.28];
    const width = 0.09 + random() * 0.07;
    for (let cross = 0; cross < 2; cross += 1) {
      const dx = cross === 0 ? width : 0.0;
      const dz = cross === 0 ? 0.0 : width;
      const quad = [
        [px - dx, py, pz - dz], [px + dx, py, pz + dz], [px + dx, py + tall, pz + dz],
        [px - dx, py, pz - dz], [px + dx, py + tall, pz + dz], [px - dx, py + tall, pz - dz],
      ];
      for (const vertex of quad) {
        positions.push(vertex[0], vertex[1], vertex[2]);
        const head = isFlower && vertex[1] > py + tall * 0.55;
        const c = head ? petal : stem;
        colors.push(c[0] * 0.95, c[1] * 0.95, c[2] * 0.95);
      }
    }
    if (isFlower) {
      const s = 0.075;
      const headQuad = [
        [px - s, py + tall, pz], [px + s, py + tall, pz], [px, py + tall + s * 2, pz],
      ];
      for (const vertex of headQuad) {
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
  constructor(scene, max = 600) {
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

  burst(x, y, z, color, count = 12, spread = 1.4, up = 2) {
    for (let i = 0; i < count; i += 1) {
      const index = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const life = 0.5 + Math.random() * 0.6;
      this.items[index] = {
        x: x + (Math.random() - 0.5) * 0.5,
        y: y + (Math.random() - 0.5) * 0.5,
        z: z + (Math.random() - 0.5) * 0.5,
        vx: (Math.random() - 0.5) * spread,
        vy: Math.random() * up + 0.4,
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
    const color = new THREE.Color();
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
      color.set(p.color);
      colors.setXYZ(i, color.r * fade, color.g * fade, color.b * fade);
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
    buildSky(this.scene);
    this.clouds = buildClouds(this.scene);
    this.islets = buildFarIslets(this.scene);
    this.particles = new Particles(this.scene);
    this.chunkMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
    this.chunks = new Map();
    this.chunkGroup = new THREE.Group();
    this.scene.add(this.chunkGroup);
    this.buildAll();

    const highlightGeometry = new THREE.BoxGeometry(1.004, 1.004, 1.004);
    this.highlight = new THREE.LineSegments(
      new THREE.EdgesGeometry(highlightGeometry),
      new THREE.LineBasicMaterial({ color: '#1b2b2f', transparent: true, opacity: 0.85 }),
    );
    this.highlight.visible = false;
    this.scene.add(this.highlight);
    this.time = 0;
  }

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
    this.flora = new THREE.Mesh(buildFlora(this.world), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.scene.add(this.flora);
    this.buildWater();
  }

  buildAllChunks() {
    const count = Math.ceil(WORLD.sx / WORLD.chunk);
    for (let cx = 0; cx < count; cx += 1) {
      for (let cz = 0; cz < Math.ceil(WORLD.sz / WORLD.chunk); cz += 1) this.buildChunk(cx, cz);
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

  /** Rebuild the slab holding a voxel, and its neighbours when the voxel sits on a seam. */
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
    const geometry = new THREE.CircleGeometry(pond.radius + 0.35, 28);
    this.water = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: '#43b7e0',
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
      depthWrite: false,
    }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.set(pond.x + 0.5, pond.y + 1.02, pond.z + 0.5);
    this.scene.add(this.water);
  }

  setAim(cell) {
    if (!cell) {
      this.highlight.visible = false;
      return;
    }
    this.highlight.visible = true;
    this.highlight.position.set(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
  }

  update(dt, time) {
    this.time += dt;
    this.particles.update(dt);
    if (this.water) this.water.position.y = this.world.pond.y + 1.02 + Math.sin(this.time * 1.4) * 0.02;
    for (const puff of this.clouds.children) {
      puff.position.y += Math.sin(this.time * 0.2 + puff.position.x) * 0.002 * puff.userData.drift;
    }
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
