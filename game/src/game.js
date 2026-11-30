// The game's brain: the modes (title, play, paused, game over, bloom), the run state (hearts,
// clock, rare seeds), breaking and placing, sowing seeds, planting rare ones in the ring, and
// the rules that end a run. Every other file in src/ is a system this one drives.
import { World } from './world.js';
import { View } from './render.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { Inventory } from './inventory.js';
import { SeedField } from './seeds.js';
import { Garden } from './garden.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import {
  AIR, BLOCKS, CLOUD, CRYSTAL, DIRT, GARDEN_SLOTS, GLOW, GRASS, HEARTS, LEAVES, POD, SEEDS,
  SEED_GROW_SECONDS, SEED_MASTERY, SEED_TYPES, STONE, STONEFRUIT, VINE, WOOD,
} from './config.js';

export const MODE = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  END: 'end',
  WON: 'won',
};

/** What a broken block gives back, keyed by block id. */
const DROPS = {
  [GRASS]: 'dirt',
  [DIRT]: 'dirt',
  [STONE]: 'stone',
  [WOOD]: 'wood',
  [LEAVES]: 'leaves',
};

const SEED_ITEM = {
  [VINE]: 'seed:vine',
  [GLOW]: 'seed:glow',
  [CLOUD]: 'seed:cloud',
  [STONEFRUIT]: 'seed:stonefruit',
};

const SEED_TYPE = {
  [VINE]: 'vine',
  [GLOW]: 'glow',
  [CLOUD]: 'cloud',
  [STONEFRUIT]: 'stonefruit',
};

/** The flat colour of a puff of debris, by block id. */
const DEBRIS = {
  [LEAVES]: '#6fc47c',
  [POD]: '#ff9ec4',
  [CRYSTAL]: '#74f0dd',
  [GLOW]: '#ffd05e',
  [CLOUD]: '#eef7ff',
  [STONEFRUIT]: '#c0a878',
};

export class Game {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.input = new Input(canvas);
    this.hud = new Hud();
    this.sound = new Sound();
    this.inventory = new Inventory();

    this.seed = options.seed ?? 7;
    this.mode = options.mode === MODE.PLAY ? MODE.PLAY : MODE.TITLE;
    this.staged = Boolean(options.shot);
    this.best = 0;
    try { this.best = Number(window.localStorage.getItem('bloomvale-best') || 0); } catch { this.best = 0; }

    this.world = new World(this.seed);
    this.view = new View(canvas, this.world);
    this.player = new Player(this.world);
    this.player.reset(this.world);
    this.seeds = new SeedField(
      this.world, this.view, this.sound, this.view.particles,
      (type, x, y, z) => this.seedGrown(type, x, y, z),
    );
    this.garden = new Garden(this.world, this.view, this.sound, this.view.particles);

    this.run = this.freshRun();
    this.digTimer = 0;
    this.placeTimer = 0;
    this.orbit = 0;
    this.lastTarget = null;
    this.cameraOverride = null;
    this.wasLocked = false;

    this.bindUi();
    this.hud.showTitle(this.best);
    this.hud.setHotbar(this.inventory);
    this.hud.setHearts(HEARTS);
    this.hud.setGoal(0, 0);
    this.hud.setJournal(this.run.grown, this.run.mastered, this.run.found, this.world.landmarks.length);
    if (this.mode === MODE.PLAY) this.hud.showPlay();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.render();
  }

  bindUi() {
    document.getElementById('start').addEventListener('click', () => this.start());
    document.getElementById('restart-over').addEventListener('click', () => this.restart());
    document.getElementById('restart-win').addEventListener('click', () => this.restart());
    document.getElementById('resume').addEventListener('click', () => this.resume());
    this.canvas.addEventListener('click', () => {
      if (this.mode === MODE.PLAY && !this.input.locked) this.input.requestLock();
    });
  }

  resize() {
    this.view.resize(window.innerWidth, window.innerHeight);
  }

  /** A clean run state. Grown and mastered are keyed by seed type, found by landmark name. */
  freshRun() {
    return {
      time: 0, hearts: HEARTS, falls: 0, collected: 0, shake: 0, step: 0, winTimer: 0,
      sown: 0, grown: {}, mastered: {}, found: {},
    };
  }

  start() {
    if (this.mode !== MODE.TITLE) return;
    this.sound.start();
    this.mode = MODE.PLAY;
    this.hud.showPlay();
    this.hud.clearFade();
    this.hud.toast('Right-click the lawn to sow a seed — it grows into the block you build with', 5600);
    this.input.requestLock();
  }

  pause() {
    if (this.mode !== MODE.PLAY) return;
    this.mode = MODE.PAUSED;
    this.hud.showPaused();
    this.input.releaseLock();
  }

  resume() {
    if (this.mode !== MODE.PAUSED) return;
    this.mode = MODE.PLAY;
    this.hud.showPlay();
    this.input.requestLock();
  }

  /** Start a fresh island. The best bloom time survives; the island itself does not. */
  restart(seed = null, mode = MODE.PLAY) {
    this.seed = seed ?? Math.floor(Math.random() * 9000) + 100;
    this.world = new World(this.seed);
    this.view.attachWorld(this.world);
    this.player.reset(this.world);
    this.seeds.reset(this.world);
    this.garden.reset(this.world);
    this.inventory.reset();

    Object.assign(this.run, this.freshRun());
    this.digTimer = 0;
    this.placeTimer = 0;
    this.wasLocked = false;
    this.lastTarget = null;

    this.hud.last.hearts = -1;
    this.hud.last.goal = '';
    this.hud.setHearts(HEARTS);
    this.hud.setGoal(0, 0);
    this.hud.setJournal(this.run.grown, this.run.mastered, this.run.found, this.world.landmarks.length);
    this.hud.setHotbar(this.inventory);
    this.hud.clearFlash();

    this.mode = mode;
    if (mode === MODE.PLAY) {
      this.hud.showPlay();
      this.hud.fadeIn();
      this.hud.toast('Right-click the lawn to sow a seed — it grows into the block you build with', 5600);
      this.input.requestLock();
    } else {
      this.hud.showTitle(this.best);
    }
    this.render();
  }

  gameOver() {
    this.mode = MODE.END;
    this.input.releaseLock();
    this.hud.showGameOver(
      this.run.collected, this.garden.bloomedCount(), this.grownTotal(), this.run.found,
    );
  }

  win() {
    this.mode = MODE.WON;
    this.sound.win();
    if (!this.best || this.run.time < this.best) {
      this.best = this.run.time;
      try { window.localStorage.setItem('bloomvale-best', String(this.best)); } catch { /* private mode */ }
    }
    this.input.releaseLock();
    this.hud.showWin(this.run.time, this.run.falls, this.grownTotal(), this.run.found);
  }

  collectRare(x, y, z) {
    this.inventory.rare += 1;
    this.run.collected = Math.min(GARDEN_SLOTS, this.run.collected + 1);
    this.sound.seedFound();
    this.view.particles.burst(x + 0.5, y + 0.5, z + 0.5, '#ff9ec4', 30, 3, 4);
    this.hud.toast(`Rare seed ${this.run.collected} of ${GARDEN_SLOTS}! Plant it at a garden pedestal`, 3200);
    this.hud.flash(0.18);
  }

  giveSeed(type, silent = false) {
    this.inventory.add(`seed:${type}`, 1);
    if (silent) return;
    this.hud.toast(`+1 ${SEEDS[type].name}`, 1500);
    this.sound.click();
  }

  commonSeed() {
    return SEED_TYPES[Math.floor(Math.random() * SEED_TYPES.length)];
  }

  grownTotal() {
    return Object.values(this.run.grown).reduce((sum, n) => sum + n, 0);
  }

  /**
   * A seed has ripened into its block. This is the twist's scoreboard: the journal fills,
   * and growing three of a kind pays back a rare seed for the garden ring.
   */
  seedGrown(type, x, y, z) {
    const grown = this.run.grown;
    grown[type] = (grown[type] ?? 0) + 1;
    this.view.particles.burst(x + 0.5, y + 1.2, z + 0.5, '#fff2c0', 14, 2.2, 2.8);

    if (grown[type] === SEED_MASTERY && !this.run.mastered[type]) {
      this.run.mastered[type] = true;
      this.inventory.rare += 1;
      this.run.collected = Math.min(GARDEN_SLOTS, this.run.collected + 1);
      this.sound.mastery();
      this.hud.flash(0.16);
      this.hud.toast(`Seed journal complete: ${SEEDS[type].name} — +1 rare seed!`, 3800);
      this.hud.setGoal(this.run.collected, this.garden.bloomedCount());
      this.view.particles.burst(x + 0.5, y + 1.4, z + 0.5, SEEDS[type].color, 34, 3.2, 4);
    } else if (grown[type] < SEED_MASTERY) {
      this.hud.toast(
        `${SEEDS[type].name} became ${BLOCKS[SEEDS[type].grows].name} — ${grown[type]} / ${SEED_MASTERY} grown`,
        2100,
      );
    }
    this.hud.setJournal(this.run.grown, this.run.mastered, this.run.found, this.world.landmarks.length);
  }

  /** Discovering a named place is the exploration beat: a toast and a line in the journal. */
  checkLandmarks() {
    const pos = this.player.pos;
    for (const place of this.world.landmarks) {
      if (this.run.found[place.name]) continue;
      if (Math.hypot(place.x + 0.5 - pos.x, place.z + 0.5 - pos.z) > 6.5) continue;
      if (Math.abs(place.y - pos.y) > 8) continue;
      this.run.found[place.name] = true;
      this.sound.discover();
      this.hud.toast(`Discovered: ${place.name}`, 2400);
      this.hud.setJournal(this.run.grown, this.run.mastered, this.run.found, this.world.landmarks.length);
    }
  }

  /** Break the aimed block and hand out whatever it gives. */
  breakTarget(target) {
    const id = this.world.get(target.x, target.y, target.z);
    if (!id) return;

    this.world.breakBlock(target.x, target.y, target.z);
    this.view.rebuildAround(target.x, target.z);
    this.sound.dig(id === STONE || id === STONEFRUIT);
    this.view.particles.burst(
      target.x + 0.5, target.y + 0.5, target.z + 0.5,
      DEBRIS[id] ?? '#c9b28b', 12, 2, 2.4,
    );

    if (DROPS[id]) this.inventory.add(DROPS[id], 1);
    if (id === LEAVES && Math.random() < 0.24) this.giveSeed(this.commonSeed());
    if (SEED_ITEM[id]) {
      this.inventory.add(SEED_ITEM[id], 1);
      this.hud.toast(`+1 ${SEEDS[SEED_TYPE[id]].name}`, 1400);
    }
    if (id === POD) {
      this.world.pods = this.world.pods.filter(
        (pod) => pod.x !== target.x || pod.y !== target.y || pod.z !== target.z,
      );
      this.collectRare(target.x, target.y, target.z);
    }
    if (id === CRYSTAL) {
      this.giveSeed(this.commonSeed(), true);
      if (Math.random() < 0.5) this.giveSeed(this.commonSeed(), true);
      this.hud.toast('Dew crystal! Seeds spill out', 1800);
    }
    this.hud.setHotbar(this.inventory);
  }

  /** Place the held block, or sow the held seed, in the empty cell before the aim. */
  placeAt(target) {
    const item = this.inventory.item();
    const cell = target.prev;
    if (!this.world.inBounds(cell.x, cell.y, cell.z)) return;
    if (this.world.get(cell.x, cell.y, cell.z) !== AIR) return;
    if (this.player.overlapBlock(cell.x, cell.y, cell.z)) return;

    if (item.seed) {
      if (this.inventory.count(item.id) <= 0) {
        this.hud.toast(`No ${item.name}s left — break leaves or crystals for more`, 2200);
        return;
      }
      if (!this.seeds.canPlant(cell.x, cell.y, cell.z)) {
        this.hud.toast('Seeds need a block to root against', 1800);
        return;
      }
      this.inventory.take(item.id);
      this.seeds.plant(item.seed, cell.x, cell.y, cell.z);
      this.run.sown += 1;
      this.sound.plant();
      this.view.particles.burst(
        cell.x + 0.5, cell.y + 0.3, cell.z + 0.5, SEEDS[item.seed].color, 10, 1.4, 1.8,
      );
      if (this.run.sown === 1) {
        this.hud.toast(`Sown! The ghost cage is the ${BLOCKS[SEEDS[item.seed].grows].name} it becomes`, 3200);
      } else {
        this.hud.toast(`${item.name} sown — it becomes ${BLOCKS[SEEDS[item.seed].grows].name} in ${SEED_GROW_SECONDS}s`, 2200);
      }
    } else {
      if (this.inventory.count(item.id) <= 0) {
        this.hud.toast(`No ${item.name} left — break some blocks`, 1800);
        return;
      }
      this.inventory.take(item.id);
      this.world.placeBlock(cell.x, cell.y, cell.z, item.block);
      this.view.rebuildAround(cell.x, cell.z);
      this.sound.place();
      this.view.particles.burst(cell.x + 0.5, cell.y + 0.2, cell.z + 0.5, item.color, 6, 1, 1);
    }
    this.hud.setHotbar(this.inventory);
  }

  /** Press E: put a rare seed in the pedestal the gardener is standing beside. */
  interact() {
    if (this.inventory.rare <= 0) {
      this.hud.toast('You have no rare seed to plant — break a pink pod first', 2200);
      return;
    }
    const index = this.garden.plantRare(this.player.pos);
    if (index < 0) {
      const near = this.garden.nearestSlot(this.player.pos);
      if (near >= 0) this.hud.toast('That pedestal is already blooming', 1600);
      else this.hud.toast('Stand at a garden pedestal to plant a rare seed', 2000);
      return;
    }
    this.inventory.rare -= 1;
    this.sound.plant();
    this.hud.toast('Rare seed planted — the pedestal is growing', 2200);
    this.hud.setGoal(this.run.collected, this.garden.bloomedCount());
  }

  loseHeart() {
    this.run.hearts -= 1;
    this.run.falls += 1;
    this.run.shake = 0.6;
    this.hud.last.hearts = -1;
    this.hud.setHearts(Math.max(0, this.run.hearts), true);
    this.hud.flash(0.5);
    this.sound.heartLost();
    if (this.run.hearts <= 0) {
      this.gameOver();
      return;
    }
    this.hud.toast(`You fell into the clouds — ${this.run.hearts} heart${this.run.hearts === 1 ? '' : 's'} left`, 2800);
    this.player.respawn();
    this.hud.fadeIn();
  }

  handleEvents() {
    for (const event of this.input.consumeEvents()) {
      if (event.type === 'select' && this.mode === MODE.PLAY) this.inventory.select(event.slot);
      else if (event.type === 'cycle' && this.mode === MODE.PLAY) this.inventory.cycle(event.amount);
      else if (event.type === 'interact' && this.mode === MODE.PLAY) this.interact();
      else if (event.type === 'restart') this.restart();
      else if (event.type === 'mute') {
        const muted = this.sound.toggleMute();
        this.hud.toast(muted ? 'Sound off' : 'Sound on', 1200);
      } else if (event.type === 'pause') {
        if (this.mode === MODE.PLAY) this.pause();
        else if (this.mode === MODE.PAUSED) this.resume();
      } else if (event.type === 'escape') {
        if (this.mode === MODE.PLAY) this.pause();
        else if (this.mode === MODE.PAUSED) this.resume();
      } else if (event.type === 'enter' || event.type === 'jump') {
        if (this.mode === MODE.TITLE) this.start();
        else if (this.mode === MODE.PAUSED) this.resume();
      } else if (event.type === 'click') {
        if (this.mode === MODE.TITLE) this.start();
        else if (this.mode === MODE.PAUSED) this.resume();
      } else if (event.type === 'lock') {
        if (event.locked) this.wasLocked = true;
        else if (this.wasLocked && this.mode === MODE.PLAY && !this.staged) {
          this.wasLocked = false;
          this.pause();
        }
      }
    }
  }

  update(dt) {
    this.handleEvents();
    if (this.mode === MODE.TITLE) {
      this.orbit += dt * 0.09;
      const garden = this.world.garden;
      if (this.cameraOverride) {
        this.view.camera.position.set(...this.cameraOverride.pos);
        this.view.camera.lookAt(...this.cameraOverride.look);
      } else {
        this.view.camera.position.set(
          garden.x + Math.cos(this.orbit) * 34, 34, garden.z + Math.sin(this.orbit) * 34,
        );
        this.view.camera.lookAt(garden.x, 24, garden.z);
      }
      this.view.setAim(null);
      this.view.update(dt);
      return;
    }

    // A staged screenshot scene keeps its framing and its HUD frozen: the world still moves
    // (sprouts grow, petals breathe) but no fall or win may paint a card over the shot.
    if (this.staged && this.cameraOverride && this.mode === MODE.PLAY) {
      this.seeds.update(dt);
      this.garden.update(dt, this.view.time);
      this.placeCamera(dt);
      this.view.setAim(null);
      this.view.update(dt);
      return;
    }

    if (this.mode === MODE.PLAY) {
      this.run.time += dt;

      const look = this.input.consumeLook();
      this.player.turn(look.x, look.y);
      const moving = this.player.update(dt, this.input);
      if (moving && this.player.onGround) {
        this.run.step += dt * (this.player.vel.x ** 2 + this.player.vel.z ** 2 > 30 ? 3.1 : 2.2);
        if (this.run.step > 1) { this.run.step = 0; this.sound.step(); }
      }

      this.seeds.update(dt);
      this.garden.update(dt, this.view.time);
      this.checkLandmarks();
      if (this.garden.complete && this.mode === MODE.PLAY) {
        this.run.winTimer += dt;
        if (this.run.winTimer > 1.6) this.win();
      }

      this.placeCamera(dt);

      this.lastTarget = this.player.target();
      this.view.setAim(this.lastTarget);
      this.digTimer -= dt;
      this.placeTimer -= dt;
      if (this.input.state.dig && this.lastTarget && this.digTimer <= 0) {
        this.digTimer = 0.19;
        this.breakTarget(this.lastTarget);
        this.lastTarget = this.player.target();
      } else if (this.input.state.place && this.lastTarget && this.placeTimer <= 0) {
        this.placeTimer = 0.24;
        this.placeAt(this.lastTarget);
      }

      if (this.player.pos.y < -12) this.loseHeart();

      this.hud.setHearts(this.run.hearts);
      this.hud.setGoal(this.run.collected, this.garden.bloomedCount());
      this.hud.setClock(this.run.time);
      this.hud.setHotbar(this.inventory);
      this.hud.setJournal(this.run.grown, this.run.mastered, this.run.found, this.world.landmarks.length);
      this.hud.prompt(this.contextPrompt());
      this.hud.hint(this.objective());
    } else if (this.mode === MODE.PAUSED) {
      this.view.setAim(null);
      this.hud.prompt('');
      this.input.consumeLook();
    } else {
      this.view.setAim(null);
    }

    if (this.mode !== MODE.PLAY) this.input.consumeLook();
    this.view.update(dt);
  }

  /** First-person eye, or a fixed camera when a screenshot scene has placed one. */
  placeCamera(dt) {
    if (this.cameraOverride) {
      this.view.camera.position.set(...this.cameraOverride.pos);
      this.view.camera.lookAt(...this.cameraOverride.look);
      return;
    }
    const eye = this.player.eye();
    this.view.camera.position.set(eye.x, eye.y, eye.z);
    this.view.camera.rotation.order = 'YXZ';
    this.view.camera.rotation.set(this.player.pitch, this.player.yaw, 0);
    if (this.run.shake > 0) {
      this.run.shake = Math.max(0, this.run.shake - dt * 1.6);
      this.view.camera.position.x += (Math.random() - 0.5) * this.run.shake * 0.5;
      this.view.camera.position.y += (Math.random() - 0.5) * this.run.shake * 0.5;
    }
  }

  /** The line under the crosshair, when the aim or the place deserves one. */
  contextPrompt() {
    if (this.lastTarget?.id === POD) return 'Break the pod — a rare seed is inside';
    if (this.inventory.item().seed && this.grownTotal() === 0 && this.lastTarget) {
      return 'Right-click to sow — this seed becomes a block';
    }
    if (this.inventory.rare > 0 && this.garden.nearestSlot(this.player.pos) >= 0) {
      const index = this.garden.nearestSlot(this.player.pos);
      if (!this.garden.slots[index].planted) return 'Press E to plant a rare seed';
    }
    return '';
  }

  objective() {
    if (this.garden.bloomedCount() >= GARDEN_SLOTS) return 'The Heartbloom opens…';
    const grown = this.grownTotal();
    if (grown === 0) {
      return 'Aim at the lawn and right-click to sow a seed. Watch it sprout — it becomes the block you build with.';
    }
    if (grown < 3) {
      return `Each seed becomes a real block. Grow ${SEED_MASTERY} of one kind to fill its journal page and earn a bonus rare seed.`;
    }
    if (this.run.collected < GARDEN_SLOTS) {
      return 'Six rare seed pods hide in the vale: a hollow tree, a pit by the lawn, the pond floor, a hilltop obelisk, a boulder and a rim ledge.';
    }
    return 'Walk up to a garden pedestal and press E to plant a rare seed. Six blooms open the Heartbloom.';
  }

  render() {
    this.view.render();
  }
}
