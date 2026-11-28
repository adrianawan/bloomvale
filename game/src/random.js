// Seeded randomness and smooth value noise. Every world, every flower and every screenshot
// scene draws from here, so seed N always grows the same island on any machine.

/** mulberry32: a compact seeded generator returning values in [0, 1). */
export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable 0..1 hash of one lattice point. */
function lattice(x, z) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const ease = (t) => t * t * (3 - 2 * t);

/** Smooth value noise in 0..1. */
export function noise2(x, z) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const fx = ease(x - x0);
  const fz = ease(z - z0);
  const near = lattice(x0, z0);
  const east = lattice(x0 + 1, z0);
  const south = lattice(x0, z0 + 1);
  const corner = lattice(x0 + 1, z0 + 1);
  const upper = near + (east - near) * fx;
  const lower = south + (corner - south) * fx;
  return upper + (lower - upper) * fz;
}

/** Fractal value noise: `octaves` layers of noise2, still in 0..1. */
export function fbm2(x, z, octaves = 3) {
  let total = 0;
  let amplitude = 0.5;
  let weight = 0;
  let fx = x;
  let fz = z;
  for (let octave = 0; octave < octaves; octave += 1) {
    total += noise2(fx, fz) * amplitude;
    weight += amplitude;
    amplitude *= 0.5;
    fx *= 2.03;
    fz *= 2.01;
  }
  return total / weight;
}

/** Per-cell jitter in -1..1, so neighbouring blocks are not the exact same shade. */
export function jitter3(x, y, z) {
  return lattice(x * 31 + y * 17, z * 13 - y * 7) * 2 - 1;
}
