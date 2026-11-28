// Bloomvale's tuning table. One place for the grid size, the block kinds, the four seed kinds
// that grow into blocks, the movement numbers and the palette. Nothing here draws or decides;
// the other systems read these numbers.

export const WORLD = { sx: 64, sy: 56, sz: 64, chunk: 16 };

// Block ids. Air is 0 so an untouched cell reads as empty.
export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAVES = 5;
export const VINE = 6;
export const GLOW = 7;
export const CLOUD = 8;
export const POD = 9;
export const CRYSTAL = 10;
export const WATER = 11;
export const STONEFRUIT = 12;

/** '#rrggbb' -> linear-light 0..1 triple, so vertex colours look right in the renderer. */
export function rgb(hex) {
  const value = parseInt(hex.slice(1), 16);
  const linear = (byte) => {
    const c = byte / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [linear((value >> 16) & 255), linear((value >> 8) & 255), linear(value & 255)];
}

/** Build one block definition from its three face tints plus any special behaviour. */
function makeBlock(name, top, side, bottom = side, extra = {}) {
  return {
    name,
    top: rgb(top),
    side: rgb(side),
    bottom: rgb(bottom),
    solid: true,
    ...extra,
  };
}

/**
 * Every block kind by id. `solid` is what the gardener's body stands on, `glow` feeds the light
 * pass, `climb` lets the player scale it and `drift` marks a block that floats upward.
 */
export const BLOCKS = [];
BLOCKS[AIR] = { name: 'air', solid: false, top: [0, 0, 0], side: [0, 0, 0], bottom: [0, 0, 0] };
BLOCKS[GRASS] = makeBlock('meadow turf', '#86d06d', '#6d9e55', '#8a5a3b', { drop: DIRT });
BLOCKS[DIRT] = makeBlock('loam', '#8a5a3b', '#8a5a3b', '#7c5134');
BLOCKS[STONE] = makeBlock('greyrock', '#939bad', '#8d93a3', '#7e8496');
BLOCKS[WOOD] = makeBlock('barkwood', '#8a5c38', '#7a4f33', '#6c452c');
BLOCKS[LEAVES] = makeBlock('leafmoss', '#5fb472', '#4f9c62', '#438a55');
BLOCKS[VINE] = makeBlock('vinebraid', '#4fb872', '#3f9a5e', '#347f4d', { climb: true });
BLOCKS[GLOW] = makeBlock('glowbloom', '#ffe37a', '#ffd05e', '#f2b94e', { glow: 1 });
BLOCKS[CLOUD] = makeBlock('cloudtuft', '#f4fbff', '#e6f1fa', '#d3e6f4', { drift: true });
BLOCKS[POD] = makeBlock('seedpod', '#ffa9c9', '#ff8fb8', '#e376a2', { glow: 0.7 });
BLOCKS[CRYSTAL] = makeBlock('dewcrystal', '#74f0dd', '#58dcc8', '#48c4b2', { glow: 0.8 });
BLOCKS[WATER] = {
  name: 'pondwater',
  solid: false,
  top: [0.35, 0.72, 0.92],
  side: [0.3, 0.66, 0.88],
  bottom: [0.3, 0.66, 0.88],
};
BLOCKS[STONEFRUIT] = makeBlock('stonefruit', '#c0a878', '#ab9469', '#98825c', { drop: STONE });

/**
 * The twist, in one table. A seed is a slow, living block: sow it, watch it sprout, and twenty
 * seconds later the block it was always going to be is part of the island.
 */
export const SEEDS = {
  vine: {
    name: 'Vine seed',
    grows: VINE,
    color: '#4fb872',
    ink: '#1d5c33',
    blurb: 'climbs a four-block braid',
  },
  glow: {
    name: 'Glow seed',
    grows: GLOW,
    color: '#ffd05e',
    ink: '#7a5410',
    blurb: 'lights the dark underside',
  },
  stonefruit: {
    name: 'Stonefruit seed',
    grows: STONEFRUIT,
    color: '#c0a878',
    ink: '#5b4a2c',
    blurb: 'heavy; never drifts',
  },
  cloud: {
    name: 'Cloud seed',
    grows: CLOUD,
    color: '#e6f1fa',
    ink: '#5b7488',
    blurb: 'standable, floats upward',
  },
};

export const SEED_TYPES = Object.keys(SEEDS);

/** The hotbar: four mined blocks and the four seed kinds, chosen with keys 1 to 8. */
export const HOTBAR = [
  { id: 'dirt', block: DIRT, name: 'Loam', color: '#8a5a3b' },
  { id: 'stone', block: STONE, name: 'Greyrock', color: '#8d93a3' },
  { id: 'wood', block: WOOD, name: 'Barkwood', color: '#7a4f33' },
  { id: 'leaves', block: LEAVES, name: 'Leafmoss', color: '#4f9c62' },
  { id: 'seed:vine', seed: 'vine', name: 'Vine seed', color: '#4fb872' },
  { id: 'seed:glow', seed: 'glow', name: 'Glow seed', color: '#ffd05e' },
  { id: 'seed:stonefruit', seed: 'stonefruit', name: 'Stonefruit seed', color: '#c0a878' },
  { id: 'seed:cloud', seed: 'cloud', name: 'Cloud seed', color: '#e6f1fa' },
];

export const PLAYER = {
  width: 0.62,
  height: 1.76,
  eye: 1.62,
  walk: 5.4,
  sprint: 8.0,
  jump: 8.4,
  gravity: 26,
  climb: 3.6,
  reach: 6.0,
  coyote: 0.1,
};

/** Seconds a sown seed needs to become its block; a rare seed blooms twice as fast. */
export const SEED_GROW_SECONDS = 20;
export const RARE_GROW_SECONDS = 7;
export const HEARTS = 3;
export const GARDEN_SLOTS = 6;

/** The fraction of a seed's growth at which each visible stage begins. */
export const SEED_STAGES = [0, 0.28, 0.55, 0.8];

export const FOG = '#cfeaf4';
