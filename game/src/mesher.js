// Meshing: turns a slab of the voxel grid into one three.js geometry. Only faces that touch
// open air (or water) become quads; each corner is darkened by its neighbours (fake ambient
// occlusion) and every face is lit by the sky above and by any glow-bloom within reach.
import { AIR, BLOCKS, WATER, WORLD } from './config.js';
import { jitter3 } from './random.js';

const FACES = [
  {
    normal: [1, 0, 0],
    shade: 0.8,
    corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
  },
  {
    normal: [-1, 0, 0],
    shade: 0.72,
    corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
  },
  {
    normal: [0, 1, 0],
    shade: 1,
    corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]],
  },
  {
    normal: [0, -1, 0],
    shade: 0.5,
    corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]],
  },
  {
    normal: [0, 0, 1],
    shade: 0.88,
    corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]],
  },
  {
    normal: [0, 0, -1],
    shade: 0.66,
    corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]],
  },
];

/** The three neighbours beside one corner of a face, on the outside of the block. */
function cornerNeighbours(bx, by, bz, face, corner) {
  const axis = face.normal[0] !== 0 ? 0 : face.normal[1] !== 0 ? 1 : 2;
  const sign = face.normal[axis];
  const base = [bx, by, bz];
  base[axis] += sign;
  const [t1, t2] = [0, 1, 2].filter((a) => a !== axis);
  const s1 = corner[t1] === 1 ? 1 : -1;
  const s2 = corner[t2] === 1 ? 1 : -1;
  const side1 = base.slice(); side1[t1] += s1;
  const side2 = base.slice(); side2[t2] += s2;
  const diag = base.slice(); diag[t1] += s1; diag[t2] += s2;
  return [side1, side2, diag];
}

/** Build the geometry (positions + per-vertex colours) of one chunk column, or null if empty. */
export function buildChunkGeometry(world, chunkX, chunkZ) {
  const size = WORLD.chunk;
  const x0 = chunkX * size;
  const z0 = chunkZ * size;
  const x1 = Math.min(x0 + size, world.sx);
  const z1 = Math.min(z0 + size, world.sz);

  const positions = [];
  const colors = [];
  const glows = world.glows.filter((g) => (
    g.x >= x0 - 6 && g.x < x1 + 6 && g.z >= z0 - 6 && g.z < z1 + 6
  ));

  const lightAt = (x, y, z) => {
    const column = world.top[z * world.sx + x] ?? 0;
    let light = y >= column ? 1 : Math.max(0.4, 1 - (column - y) * 0.07);
    for (let i = 0; i < glows.length; i += 1) {
      const g = glows[i];
      const dx = g.x - x;
      const dy = g.y - y;
      const dz = g.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 36) continue;
      const fall = 1 - Math.sqrt(d2) / 6;
      light += g.power * fall * fall * 1.5;
    }
    return Math.min(1.7, light);
  };

  for (let y = 0; y < world.sy; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.data[(y * world.sz + z) * world.sx + x];
        if (id === AIR || id === WATER) continue;
        const def = BLOCKS[id];
        const tint = 1 + jitter3(x, y, z) * 0.05;
        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          const neighbour = world.get(nx, ny, nz);
          if (neighbour !== AIR && neighbour !== WATER) continue;
          const light = lightAt(nx, ny, nz);
          const base = face.normal[1] > 0 ? def.top : face.normal[1] < 0 ? def.bottom : def.side;
          const shade = face.shade * tint * light;
          const quad = face.corners;
          const ao = [];
          for (let c = 0; c < 4; c += 1) {
            const [s1, s2, diag] = cornerNeighbours(x, y, z, face, quad[c]);
            const n1 = BLOCKS[world.get(s1[0], s1[1], s1[2])].solid ? 1 : 0;
            const n2 = BLOCKS[world.get(s2[0], s2[1], s2[2])].solid ? 1 : 0;
            const nd = BLOCKS[world.get(diag[0], diag[1], diag[2])].solid ? 1 : 0;
            const occluded = n1 && n2 ? 3 : n1 + n2 + nd;
            ao.push([1, 0.87, 0.75, 0.62][occluded]);
          }
          const order = [0, 1, 2, 0, 2, 3];
          for (const k of order) {
            const c = quad[k];
            positions.push(x + c[0], y + c[1], z + c[2]);
            const m = shade * ao[k];
            colors.push(base[0] * m, base[1] * m, base[2] * m);
          }
        }
      }
    }
  }

  if (positions.length === 0) return null;
  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
  };
}
