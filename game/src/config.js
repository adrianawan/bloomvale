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
BLOCKS[GRASS] = makeBlock('meadow turf', '#63bf4d', '#4a8f3c', '#8a5530', { drop: DIRT });
BLOCKS[DIRT] = makeBlock('loam', '#9c6136', '#8a5530', '#79492a');
BLOCKS[STONE] = makeBlock('greyrock', '#a7b0c0', '#8f98ab', '#78808f');
BLOCKS[WOOD] = makeBlock('barkwood', '#a06a3c', '#8a5a33', '#71482a');
BLOCKS[LEAVES] = makeBlock('leafmoss', '#4dab57', '#3b8f45', '#2f7839');
BLOCKS[VINE] = makeBlock('vinebraid', '#35c46a', '#2aa657', '#228747', { climb: true });
BLOCKS[GLOW] = makeBlock('glowbloom', '#ffe36b', '#ffd23f', '#f5b712', { glow: 1 });
BLOCKS[CLOUD] = makeBlock('cloudtuft', '#ffffff', '#e8f4ff', '#cfe4f7', { drift: true });
BLOCKS[POD] = makeBlock('seedpod', '#ff85bd', '#ff5fa8', '#e2468c', { glow: 0.7 });
BLOCKS[CRYSTAL] = makeBlock('dewcrystal', '#5df3e6', '#37ded0', '#23c3b6', { glow: 0.8 });
BLOCKS[WATER] = {
  name: 'pondwater',
  solid: false,
  top: [0.35, 0.72, 0.92],
  side: [0.3, 0.66, 0.88],
  bottom: [0.3, 0.66, 0.88],
};
BLOCKS[STONEFRUIT] = makeBlock('stonefruit', '#c9a468', '#b08c56', '#977444', { drop: STONE });

/**
 * The twist, in one table. A seed is a slow, living block: sow it, watch it sprout, and twenty
 * seconds later the block it was always going to be is part of the island.
 */
export const SEEDS = {
  vine: {
    name: 'Vine seed',
    grows: VINE,
    color: '#2ec96b',
    ink: '#1d5c33',
    blurb: 'climbs a four-block braid',
  },
  glow: {
    name: 'Glow seed',
    grows: GLOW,
    color: '#ffcf3d',
    ink: '#7a5410',
    blurb: 'lights the dark underside',
  },
  stonefruit: {
    name: 'Stonefruit seed',
    grows: STONEFRUIT,
    color: '#c9a468',
    ink: '#5b4a2c',
    blurb: 'heavy; never drifts',
  },
  cloud: {
    name: 'Cloud seed',
    grows: CLOUD,
    color: '#eef8ff',
    ink: '#5b7488',
    blurb: 'standable, floats upward',
  },
};

export const SEED_TYPES = Object.keys(SEEDS);

/** The hotbar: four mined blocks and the four seed kinds, chosen with keys 1 to 8. */
export const HOTBAR = [
  { id: 'dirt', block: DIRT, name: 'Loam', color: '#8a5a3b' },
  { id: 'stone', block: STONE, name: 'Greyrock', color: '#8f98ab' },
  { id: 'wood', block: WOOD, name: 'Barkwood', color: '#7a4f33' },
  { id: 'leaves', block: LEAVES, name: 'Leafmoss', color: '#4f9c62' },
  { id: 'seed:vine', seed: 'vine', name: 'Vine seed', color: '#2ec96b' },
  { id: 'seed:glow', seed: 'glow', name: 'Glow seed', color: '#ffcf3d' },
  { id: 'seed:stonefruit', seed: 'stonefruit', name: 'Stonefruit seed', color: '#c9a468' },
  { id: 'seed:cloud', seed: 'cloud', name: 'Cloud seed', color: '#eef8ff' },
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
export const SEED_GROW_SECONDS = 15;
export const RARE_GROW_SECONDS = 6;
export const HEARTS = 3;
export const GARDEN_SLOTS = 6;

/** Grow this many of one seed kind to fill its page in the seed journal. */
export const SEED_MASTERY = 3;

/** The fraction of a seed's growth at which each visible stage begins. */
export const SEED_STAGES = [0, 0.28, 0.55, 0.8];

export const FOG = '#cfeaf4';
