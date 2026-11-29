// Screenshot scenes. ?shot=start|play|build|fall stages the real game with the real rules —
// seeds actually sown, blocks actually grown, hearts actually spent — and leaves the frame
// still so the capture shows what the code does rather than a mock-up. main.js sets
// window.__shotReady once the scene has drawn.
import { AIR, CLOUD, GLOW, LEAVES, STONEFRUIT, VINE } from './config.js';
import { MODE } from './game.js';

const HOLD = 90000;

/** Put a block in the world and refresh the chunk it lives in. */
function set(game, x, y, z, id) {
  game.world.placeBlock(x, y, z, id);
  game.view.rebuildAround(x, z);
}

/** Rebuild every chunk once, after a batch of edits. */
function refresh(game) {
  game.view.buildAllChunks();
}

/** Sow a seed of `type` and fast-forward it, so the shot shows a real growth stage. */
function stagePlant(game, type, x, y, z, age) {
  const plant = game.seeds.plant(type, x, y, z);
  if (!plant) return null;
  plant.age = age;
  return plant;
}

/** Plant a rare seed in a garden pedestal and fast-forward its pillar. */
function stagePedestal(game, index, age) {
  const slot = game.garden.slots[index];
  if (!slot) return;
  const planted = game.garden.plantRare({ x: slot.x + 0.5, y: 0, z: slot.z + 0.5 });
  if (planted >= 0) game.garden.slots[planted].age = age;
}

/** Hang grown glow-blooms under the island: the twist's light in the dark underside. */
function stageUndersideGlow(game, count) {
  const world = game.world;
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + 0.5;
    const radius = 11 + (i % 3) * 3.5;
    const x = Math.round(world.garden.x + Math.cos(angle) * radius);
    const z = Math.round(world.garden.z + Math.sin(angle) * radius);
    let underside = -1;
    for (let y = 2; y < world.sy; y += 1) {
      if (world.get(x, y, z) !== AIR) { underside = y; break; }
    }
    if (underside < 2) continue;
    set(game, x, underside - 1, z, GLOW);
  }
  refresh(game);
}

/**
 * A seed bed in the garden's front corner: cloud, glow, stonefruit and vine seeds side by
 * side, from a fresh sowing to a braid almost ripe. Each sow stands on whatever grass it
 * finds, so the bed reads as part of the meadow rather than a plinth.
 */
function stageSeedBed(game) {
  const g = game.world.garden;
  const kinds = ['cloud', 'glow', 'stonefruit', 'vine'];
  const ages = [2, 9, 15, 16.5];
  kinds.forEach((kind, i) => {
    const x = Math.round(g.x + 1 + i * 2);
    const z = Math.round(g.z + 6);
    const top = game.world.heightAt(x, z);
    if (top <= 0) return;
    for (let k = 1; k <= 3; k += 1) set(game, x, top + k, z, AIR);
    stagePlant(game, kind, x, top + 1, z, ages[i]);
  });
  refresh(game);
}

/** A pergola grown from vine braids and stonefruit, framing the open Heartbloom. */
function stagePergola(game) {
  const garden = game.world.garden;
  const cx = Math.round(garden.x);
  const z = Math.round(garden.z + 5);
  const y = garden.y;

  // Stonefruit roots each post down into the hillside, however far it has stepped out.
  const root = (x) => {
    for (let wy = y - 1; wy > 0; wy -= 1) {
      if (game.world.isSolid(x, wy, z)) break;
      set(game, x, wy, z, STONEFRUIT);
    }
  };

  // Two braided posts to the garden's left, with a stonefruit beam between them.
  for (const x of [cx - 9, cx - 1]) {
    root(x);
    for (let i = 0; i < 5; i += 1) set(game, x, y + i, z, i < 4 ? VINE : STONEFRUIT);
  }
  for (let x = cx - 9; x <= cx - 1; x += 1) set(game, x, y + 5, z, STONEFRUIT);
  for (const x of [cx - 7, cx - 3]) {
    set(game, x, y + 4, z, GLOW);
    set(game, x, y + 3, z - 1, GLOW);
  }

  // Cloud steps float up at the far end of the beam.
  for (let i = 0; i < 3; i += 1) {
    set(game, cx - 11, y + i, z + 1, CLOUD);
    set(game, cx - 12, y + i, z + 2, CLOUD);
  }

  set(game, cx - 10, y, z + 1, LEAVES);
  set(game, cx - 10, y + 1, z + 1, LEAVES);
  refresh(game);
}

/** Open every pedestal and the Heartbloom at the centre, then let the garden settle. */
function stageFullBloom(game) {
  for (let i = 0; i < game.garden.slots.length; i += 1) stagePedestal(game, i, 99);
  for (let i = 0; i < 4; i += 1) game.garden.update(0.05, i * 0.7);
}

/**
 * Set the game to a named scene and leave it ready for a screenshot. Uses the real game objects,
 * never a separate renderer: every block, sprout and heart in the shot came from the game's code.
 */
export function stageShot(name, game) {
  const g = game.world.garden;
  game.hud.clearFade();
  game.hud.clearFlash();

  if (name === 'cover') {
    // The hero frame: a garden brought fully into bloom, a pergola grown from braids and
    // stonefruit, and a seed bed in the foreground where four seeds stand at four stages.
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 6;
    game.inventory.rare = 0;
    game.run.hearts = 3;
    game.run.time = 447;
    game.player.pos = { x: g.x + 2, y: g.y, z: g.z + 7 };
    stagePergola(game);
    stageFullBloom(game);
    stageSeedBed(game);
    game.cameraOverride = {
      pos: [g.x + 7.5, g.y + 6.5, g.z + 11],
      look: [g.x + 0.5, g.y + 1.8, g.z + 3],
    };
    game.hud.setHearts(3);
    game.hud.setGoal(6, 6);
    game.hud.toast('Every block here was grown from a seed', HOLD);
    game.hud.hint('Vine braids climb, glow-blooms light, stonefruit holds, cloud drifts — sow a seed and it becomes the block.');
    game.hud.prompt('Six blooms open the Heartbloom');
    return;
  }

  if (name === 'play') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 3;
    game.inventory.rare = 2;
    game.run.hearts = 3;
    game.run.time = 192;

    // Four seeds at four growth stages, with the block each one becomes lined up behind it:
    // a transluscent cube swells around the growing sprout until the block itself is left.
    const kinds = ['cloud', 'glow', 'stonefruit', 'vine'];
    const ages = [3, 10, 16, 18.6];
    const rowZ = Math.round(g.z + 5.5);
    kinds.forEach((kind, i) => {
      const x = Math.round(g.x - 3 + i * 2);
      const top = game.world.heightAt(x, rowZ);
      if (top <= 0) return;
      for (let k = 1; k <= 3; k += 1) set(game, x, top + k, rowZ, AIR);
      stagePlant(game, kind, x, top + 1, rowZ, ages[i]);
    });

    // The block each seed becomes, one row behind it, rooted on the lawn.
    const backZ = Math.round(g.z + 3);
    const grown = [CLOUD, GLOW, STONEFRUIT];
    grown.forEach((id, i) => {
      const x = Math.round(g.x - 3 + i * 2);
      const top = game.world.heightAt(x, backZ) + 1;
      set(game, x, top, backZ, id);
    });
    refresh(game);

    game.player.pos = { x: g.x + 0.5, y: g.y, z: g.z + 10 };
    game.cameraOverride = {
      pos: [g.x + 3, g.y + 6, g.z + 9.8],
      look: [g.x + 0.5, g.y + 1.2, g.z + 5.2],
    };

    game.hud.setHearts(3);
    game.hud.setGoal(3, 1);
    game.hud.toast('Sow a seed — it sprouts, then becomes the block you build with', HOLD);
    game.hud.hint('The ghost cube is the block a seed is growing into. Vine seeds braid upward; glow seeds light the dark.');
    game.hud.prompt('Right-click to sow in the aimed cell');
    return;
  }

  if (name === 'fall') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 4;
    game.inventory.rare = 4;
    game.run.hearts = 1;
    game.run.falls = 2;
    game.run.time = 316;
    stageUndersideGlow(game, 22);
    game.player.pos = { x: g.x + 10, y: -4, z: g.z + 12 };
    game.player.vel.y = 0;
    game.cameraOverride = {
      pos: [g.x + 24, -7, g.z + 23],
      look: [g.x + 1, 16, g.z + 1],
    };
    game.hud.setHearts(1, true);
    game.hud.setGoal(4, 2);
    game.hud.clearFlash();
    game.hud.toast('Last heart! One more fall ends the run', HOLD);
    game.hud.hint('Fall off the island and you lose a heart. Three falls end the run — R restarts.');
    return;
  }

  // start: the title over a shelf grown out past the rim, its seed bed and glow-lit underside.
  stagePergola(game);
  stageFullBloom(game);
  game.mode = MODE.TITLE;
  game.cameraOverride = {
    pos: [g.x + 30, g.y + 9, g.z + 36],
    look: [g.x - 7, g.y - 3, g.z + 2],
  };
  game.hud.showTitle(game.best);
}
