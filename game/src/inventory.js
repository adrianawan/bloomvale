// The gardener's pouch: the eight hotbar slots, how many of each thing is carried, and the rare
// seeds destined for the garden ring. Counts are keyed by hotbar id ('dirt', 'seed:vine', ...).
import { HOTBAR } from './config.js';

/** What a fresh gardener walks into the vale with: a little soil and one of each seed. */
const STARTING = {
  dirt: 6,
  'seed:vine': 2,
  'seed:cloud': 2,
  'seed:glow': 1,
  'seed:stonefruit': 1,
};

export class Inventory {
  constructor() {
    this.counts = {};
    this.selected = 0;
    this.rare = 0;
    this.reset();
  }

  reset() {
    for (const item of HOTBAR) this.counts[item.id] = STARTING[item.id] ?? 0;
    // Start holding a seed: the twist is the first thing a new gardener does, not a find.
    this.selected = HOTBAR.findIndex((item) => item.seed === 'vine');
    this.rare = 0;
  }

  item() {
    const index = Math.max(0, Math.min(HOTBAR.length - 1, this.selected));
    return HOTBAR[index];
  }

  count(id) {
    return this.counts[id] ?? 0;
  }

  add(id, amount = 1) {
    if (!(id in this.counts)) return;
    this.counts[id] = Math.min(99, this.counts[id] + amount);
  }

  take(id, amount = 1) {
    if (this.count(id) < amount) return false;
    this.counts[id] -= amount;
    return true;
  }

  select(index) {
    this.selected = Math.max(0, Math.min(HOTBAR.length - 1, index));
  }

  cycle(amount) {
    this.selected = (this.selected + amount + HOTBAR.length) % HOTBAR.length;
  }
}
