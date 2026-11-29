// Meshing. One slab of the voxel grid in, one three.js geometry out: a quad for every face that
// touches open air, each corner darkened by its solid neighbours (baked ambient occlusion) and
// each face lit by the sky above plus any glow-bloom within reach. No textures are loaded.
import { AIR, BLOCKS, GRASS, VINE, WATER, WORLD } from './config.js';
import { jitter3 } from './random.js';

/** The six face directions, with their corner rings wound counter-clockwise from outside. */
const FACES = [
  { normal: [1, 0, 0], shade: 0.86, tint: [1.02, 0.98, 0.92], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { normal: [-1, 0, 0], shade: 0.7, tint: [0.9, 0.94, 1.02], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { normal: [0, 1, 0], shade: 1.04, tint: [1.04, 1, 0.93], corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { normal: [0, -1, 0], shade: 0.46, tint: [0.84, 0.87, 0.96], corners: [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]] },
  { normal: [0, 0, 1], shade: 0.92, tint: [1, 0.99, 0.95], corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { normal: [0, 0, -1], shade: 0.64, tint: [0.9, 0.93, 1.02], corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const AO_STEPS = [1, 0.82, 0.66, 0.52];
const TRIANGLE_ORDER = [0, 1, 2, 0, 2, 3];

/** The three solid neighbours that meet at one corner, on the outside of the face. */
function cornerOccluders(x, y, z, face, corner) {
  const axis = face.normal[0] !== 0 ? 0 : face.normal[1] !== 0 ? 1 : 2;
  const outside = [x, y, z];
  outside[axis] += face.normal[axis];
  const [first, second] = [0, 1, 2].filter((a) => a !== axis);
  const signA = corner[first] === 1 ? 1 : -1;
  const signB = corner[second] === 1 ? 1 : -1;
  const sideA = outside.slice();
  sideA[first] += signA;
  const sideB = outside.slice();
  sideB[second] += signB;
  const diagonal = outside.slice();
  diagonal[first] += signA;
  diagonal[second] += signB;
  return [sideA, sideB, diagonal];
}

/** Build positions and per-vertex colours for one 16x16 chunk column, or null when it is empty. */
export function buildChunkGeometry(world, chunkX, chunkZ) {
  const size = WORLD.chunk;
  const x0 = chunkX * size;
  const z0 = chunkZ * size;
  const x1 = Math.min(x0 + size, world.sx);
  const z1 = Math.min(z0 + size, world.sz);

  const positions = [];
  const colors = [];

  // Only the glow cells that can reach this chunk matter to the light pass.
  const glows = world.glows.filter((glow) => (
    glow.x >= x0 - 6 && glow.x < x1 + 6 && glow.z >= z0 - 6 && glow.z < z1 + 6
  ));

  const lightAt = (x, y, z) => {
    const column = world.top[z * world.sx + x] ?? 0;
    let light = y >= column ? 1 : Math.max(0.46, 1 - (column - y) * 0.06);
    for (let i = 0; i < glows.length; i += 1) {
      const glow = glows[i];
      const dx = glow.x - x;
      const dy = glow.y - y;
      const dz = glow.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 49) continue;
      const falloff = 1 - Math.sqrt(d2) / 7;
      light += glow.power * falloff * falloff * 1.7;
    }
    return Math.min(1.75, light);
  };

  for (let y = 0; y < world.sy; y += 1) {
    for (let z = z0; z < z1; z += 1) {
      for (let x = x0; x < x1; x += 1) {
        const id = world.data[(y * world.sz + z) * world.sx + x];
        if (id === AIR || id === WATER) continue;
        const def = BLOCKS[id];
        // Fine jitter keeps every block a touch different; a wider, slower meadow tone
        // makes the turf read as pasture rather than one flat green sheet.
        const patch = id === GRASS ? 1 + jitter3(x >> 2, 7, z >> 2) * 0.13 : 1;
        const tint = (1 + jitter3(x, y, z) * 0.05) * patch;
        // A vine-braid is a climbing stalk, not a wall, so it meshes as a slim post with
        // every face showing instead of a full cube.

        const braid = id === VINE;
        const inset = braid ? 0.26 : 0;

        for (let f = 0; f < FACES.length; f += 1) {
          const face = FACES[f];
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          if (!braid) {
            const neighbour = world.get(nx, ny, nz);
            if (neighbour !== AIR && neighbour !== WATER) continue;
          }

          const light = lightAt(braid ? x : nx, braid ? y : ny, braid ? z : nz);
          const base = face.normal[1] > 0 ? def.top : face.normal[1] < 0 ? def.bottom : def.side;
          const shade = face.shade * tint * light;
          const [warmR, warmG, warmB] = face.tint;
          const ring = face.corners;

          const ao = [1, 1, 1, 1];
          if (!braid) {
            for (let c = 0; c < 4; c += 1) {
              const [sideA, sideB, diagonal] = cornerOccluders(x, y, z, face, ring[c]);
              const nearA = BLOCKS[world.get(sideA[0], sideA[1], sideA[2])].solid ? 1 : 0;
              const nearB = BLOCKS[world.get(sideB[0], sideB[1], sideB[2])].solid ? 1 : 0;
              const far = BLOCKS[world.get(diagonal[0], diagonal[1], diagonal[2])].solid ? 1 : 0;
              ao[c] = AO_STEPS[nearA && nearB ? 3 : nearA + nearB + far];
            }
          }

          for (const k of TRIANGLE_ORDER) {
            const corner = ring[k];
            positions.push(
              x + inset + corner[0] * (1 - inset * 2),
              y + corner[1],
              z + inset + corner[2] * (1 - inset * 2),
            );
            // A vine braid alternates block by block, so a grown column reads as a weave.
            const weave = braid && (x + y + z) % 2 !== 0 ? 0.72 : 1;
            const amount = shade * ao[k] * weave;
            colors.push(base[0] * amount * warmR, base[1] * amount * warmG, base[2] * amount * warmB);
          }
        }
      }
    }
  }

  if (positions.length === 0) return null;
  return { positions: new Float32Array(positions), colors: new Float32Array(colors) };
}
