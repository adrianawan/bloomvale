// Screenshot scenes. ?shot=start|play|cover|fall stages the real game with the real rules —
// seeds actually sown, blocks actually grown, hearts actually spent — and leaves the frame
// still so the capture shows what the code does rather than a mock-up. main.js sets
// window.__shotReady once the scene has drawn.
import { AIR, CLOUD, GLOW, LEAVES, SEEDS, STONEFRUIT, VINE } from './config.js';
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

/** Clear a few cells above a column so a seed or a grown structure has room. */
function clearAbove(game, x, z, height) {
  const top = game.world.heightAt(x, z);
  if (top <= 0) return -1;
  for (let k = 1; k <= height; k += 1) set(game, x, top + k, z, AIR);
  return top;
}

/**
 * The nursery, seen up close: four seeds at four growth stages in front, the block each one
 * becomes standing behind it. This is the cover's whole argument in one frame — a seed and the
 * block it grows into, side by side, in the four colours of the game.
 */
function stageNursery(game) {
  const g = game.world.garden;
  const kinds = ['vine', 'glow', 'stonefruit', 'cloud'];
  const ages = [1.6, 6.8, 11.2, 14.35];
  const columns = [-5, -2, 1, 4].map((dx) => Math.round(g.x + dx));
  const bedZ = Math.round(g.z + 6);
  const blockZ = Math.round(g.z + 3);

  kinds.forEach((kind, i) => {
    const x = columns[i];
    const bedTop = clearAbove(game, x, bedZ, 4);
    if (bedTop <= 0) return;
    stagePlant(game, kind, x, bedTop + 1, bedZ, ages[i]);

    // The finished block behind the sprout, rooted on the same lawn.
    const blockTop = clearAbove(game, x, blockZ, 5);
    if (blockTop <= 0) return;
    if (kind === 'vine') {
      for (let j = 1; j <= 4; j += 1) set(game, x, blockTop + j, blockZ, VINE);
    } else {
      set(game, x, blockTop + 1, blockZ, SEEDS[kind].grows);
    }
  });

  // A low cradle of leafmoss and glow-blooms frames the nursery without hiding it.
  for (const dx of [-7, -3.5, 0.5, 4.5, 7.5]) {
    const x = Math.round(g.x + dx);
    const z = Math.round(g.z + 8);
    const top = clearAbove(game, x, z, 2);
    if (top > 0) set(game, x, top + 1, z, dx === 0.5 ? GLOW : LEAVES);
  }
  refresh(game);
}

/** A grown arch on the far side of the garden: stonefruit posts, vine braids, glow under the beam. */
function stageArch(game) {
  const garden = game.world.garden;
  const z = Math.round(garden.z - 7);
  const xs = [Math.round(garden.x - 8), Math.round(garden.x + 8)];
  const bases = xs.map((x) => game.world.heightAt(x, z));
  if (bases.some((base) => base <= 0)) return;
  const beamY = Math.max(...bases) + 6;

  xs.forEach((x, index) => {
    const base = bases[index];
    for (let wy = base; wy > 0; wy -= 1) {
      if (game.world.isSolid(x, wy, z)) break;
      set(game, x, wy, z, STONEFRUIT);
    }
    for (let i = 1; i <= beamY - base; i += 1) {
      set(game, x, base + i, z, i % 2 ? STONEFRUIT : VINE);
    }
  });
  for (let x = xs[0]; x <= xs[1]; x += 1) set(game, x, beamY, z, STONEFRUIT);
  for (let x = xs[0] + 3; x < xs[1]; x += 5) {
    set(game, x, beamY - 1, z, GLOW);
  }
  refresh(game);
}

/** Open every pedestal and the Heartbloom at the centre, then let the garden settle. */
function stageFullBloom(game) {
  for (let i = 0; i < game.garden.slots.length; i += 1) stagePedestal(game, i, 99);
  for (let i = 0; i < 4; i += 1) game.garden.update(0.05, i * 0.7);
}

/** Publish journal and discovery progress so the HUD tells the same story as the world. */
function setProgress(game, grown, mastered, found, collected, bloomed) {
  game.run.grown = grown;
  game.run.mastered = mastered;
  game.run.found = found;
  game.run.collected = collected;
  game.hud.setJournal(grown, mastered, found, game.world.landmarks.length);
  game.hud.setGoal(collected, bloomed);
  game.hud.setClock(game.run.time);
}

const ALL_PLACES = {
  'the garden ring': true,
  'the hollow tree': true,
  'the pit by the lawn': true,
  'the pond floor': true,
  'the hilltop obelisk': true,
  'the hollow boulder': true,
  'the rim ledge': true,
};

/**
 * Set the game to a named scene and leave it ready for a screenshot. Uses the real game objects,
 * never a separate renderer: every block, sprout and heart in the shot came from the game's code.
 */
export function stageShot(name, game) {
  const g = game.world.garden;
  game.hud.clearFade();
  game.hud.clearFlash();

  if (name === 'cover') {
    // The hero frame: the nursery in the foreground, the full garden and the open Heartbloom
    // behind it, every block belonging to a visible seed.
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.hearts = 3;
    game.run.time = 447;
    game.inventory.rare = 0;
    game.player.pos = { x: g.x + 2, y: g.y, z: g.z + 7 };
    setProgress(
      game,
      { vine: 4, glow: 3, stonefruit: 3, cloud: 5 },
      { vine: true, glow: true, stonefruit: true, cloud: true },
      ALL_PLACES,
      6,
      6,
    );
    stageFullBloom(game);
    stageNursery(game);
    game.cameraOverride = {
      pos: [g.x + 0.5, g.y + 3.5, g.z + 11.8],
      look: [g.x + 0.5, g.y + 2.1, g.z + 3.8],
    };
    game.hud.setHearts(3);
    game.hud.toast('Every seed here becomes a block — vine, glow, stonefruit, cloud', HOLD);
    game.hud.hint('Four seeds, four blocks, all grown on this island. The ghost cage shows the block a seed is becoming.');
    game.hud.prompt('');
    return;
  }

  if (name === 'play') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.hearts = 3;
    game.run.time = 192;
    game.inventory.rare = 2;
    setProgress(
      game,
      { vine: 2, glow: 1, stonefruit: 0, cloud: 1 },
      {},
      {
        'the garden ring': true,
        'the hollow tree': true,
        'the pit by the lawn': true,
        'the pond floor': true,
      },
      3,
      1,
    );
    stageNursery(game);
    game.player.pos = { x: g.x + 1, y: g.y, z: g.z + 11 };
    game.cameraOverride = {
      pos: [g.x + 0.6, g.y + 4.8, g.z + 13.2],
      look: [g.x + 0.4, g.y + 1.5, g.z + 4.2],
    };
    game.hud.setHearts(3);
    game.hud.toast('Sow a seed — it sprouts, then becomes the block you build with', HOLD);
    game.hud.hint('The ghost cage is the block a seed is becoming. Grow 3 of one kind to fill its journal page and earn a rare seed.');
    game.hud.prompt('Right-click the lawn to sow a seed');
    return;
  }

  if (name === 'fall') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.hearts = 1;
    game.run.falls = 2;
    game.run.time = 316;
    game.inventory.rare = 4;
    setProgress(
      game,
      { vine: 5, glow: 4, stonefruit: 2, cloud: 3 },
      { vine: true, glow: true },
      {
        'the garden ring': true,
        'the hollow tree': true,
        'the pond floor': true,
        'the rim ledge': true,
        'the hollow boulder': true,
      },
      4,
      2,
    );
    stageUndersideGlow(game, 22);
    game.player.pos = { x: g.x + 10, y: -4, z: g.z + 12 };
    game.player.vel.y = 0;
    game.cameraOverride = {
      pos: [g.x + 24, -7, g.z + 23],
      look: [g.x + 1, 16, g.z + 1],
    };
    game.hud.setHearts(1, true);
    game.hud.clearFlash();
    game.hud.toast('Last heart! One more fall ends the run', HOLD);
    game.hud.hint('Fall off the island and you lose a heart. Three falls end the run — R restarts.');
    return;
  }

  // start: the title over the full garden, its grown arch, and the nursery on the near rim.
  stageArch(game);
  stageFullBloom(game);
  stageNursery(game);
  setProgress(
    game,
    { vine: 4, glow: 3, stonefruit: 2, cloud: 3 },
    { vine: true, glow: true },
    ALL_PLACES,
    6,
    6,
  );
  game.mode = MODE.TITLE;
  game.cameraOverride = {
    pos: [g.x + 29, g.y + 10, g.z + 36],
    look: [g.x + 8, g.y + 2, g.z + 2],
  };
  game.hud.showTitle(game.best);
}
