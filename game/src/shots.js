// Screenshot scenes: ?shot=start|play|build|fall stages the real game with the real rules (seeds
// planted, blocks grown, hearts lost) and leaves the frame still, so each screenshot shows what
// the code actually does rather than a mock-up.
import { AIR, CLOUD, GLOW, LEAVES, STONE, STONEFRUIT, VINE } from './config.js';
import { MODE } from './game.js';

const LONG = 90000;

/** Put a block in the world and keep the chunk it lives in up to date. */
function set(game, x, y, z, id) {
  game.world.placeBlock(x, y, z, id);
  game.view.rebuildAround(x, z);
}

/** Rebuild every chunk once after a batch of edits. */
function refresh(game) {
  game.view.buildAllChunks();
}

/** Plant a seed of `type` and fast-forward its age, so the shot shows a real growth stage. */
function stagePlant(game, type, x, y, z, age) {
  if (!game.seeds.plant(type, x, y, z)) return null;
  const plant = game.seeds.plants[game.seeds.plants.length - 1];
  plant.age = age;
  return plant;
}

/** Put a rare seed in a garden pedestal and fast-forward it. */
function stagePedestal(game, index, age) {
  const slot = game.garden.slots[index];
  if (!slot) return;
  const planted = game.garden.plantRare({ x: slot.x + 0.5, y: 0, z: slot.z + 0.5 });
  if (planted >= 0) game.garden.slots[planted].age = age;
}

/** Hang glow-blooms under the island: the twist's light in the dark underside. */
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

/** The pergola in the build shot: grown columns, a vine braid, cloud steps and a glow nook. */
function stagePergola(game) {
  const g = game.world.garden;
  const x = Math.round(g.x - 5);
  const z = Math.round(g.z + 1);
  const y = g.y;
  for (let i = 0; i < 3; i += 1) set(game, x, y + i, z, STONEFRUIT);
  for (let i = 0; i < 3; i += 1) set(game, x, y + 3, z + i, STONE);
  set(game, x + 1, y + 3, z + 1, STONE);
  set(game, x + 2, y + 3, z + 1, STONE);
  set(game, x + 1, y + 2, z + 1, GLOW);
  set(game, x + 2, y + 2, z + 1, GLOW);
  for (let i = 0; i < 2; i += 1) set(game, x + 3, y + i, z + 1, STONEFRUIT);
  for (let i = 0; i < 4; i += 1) set(game, x + 3, y + 2 + i, z + 1, VINE);
  for (let i = 0; i < 2; i += 1) set(game, x + 4, y + 1 + i, z + 1, CLOUD);
  set(game, x + 4, y + 2, z + 2, CLOUD);
  set(game, x + 6, y + 2, z + 1, CLOUD);
  set(game, x + 7, y, z + 1, LEAVES);
  set(game, x + 7, y + 1, z + 1, LEAVES);
  refresh(game);
}

/**
 * Set the game to a named scene (start, play, build or fall; anything else is start) and leave it
 * ready for a screenshot. Uses the real game objects, never a separate renderer.
 */
export function stageShot(name, game) {
  const g = game.world.garden;
  game.hud.clearFade();
  if (name === 'play') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 2;
    game.inventory.rare = 2;
    game.run.hearts = 3;
    game.run.time = 132;
    game.player.pos = { x: g.x + 0.5, y: g.y, z: g.z - 8 };
    game.cameraOverride = {
      pos: [g.x + 0.5, g.y + 1.9, g.z - 8.5],
      look: [g.x + 0.5, g.y + 1.3, g.z - 1],
    };
    stagePlant(game, 'vine', Math.round(g.x - 4), g.y, Math.round(g.z - 4), 18);
    stagePlant(game, 'glow', Math.round(g.x - 2), g.y, Math.round(g.z - 5), 14);
    stagePlant(game, 'cloud', Math.round(g.x + 1), g.y, Math.round(g.z - 4), 9);
    stagePlant(game, 'stonefruit', Math.round(g.x + 3), g.y, Math.round(g.z - 5), 4);
    stagePlant(game, 'vine', Math.round(g.x + 5), g.y, Math.round(g.z - 3), 1);
    game.hud.setHearts(3);
    game.hud.setGoal(2, 0);
    game.hud.toast('Seeds grow where you plant them — right-click to sow', LONG);
    game.hud.hint(game.objective());
    return;
  }
  if (name === 'build') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 6;
    game.inventory.rare = 0;
    game.run.hearts = 2;
    game.run.time = 407;
    game.player.pos = { x: g.x + 2, y: g.y + 3, z: g.z + 1 };
    stagePergola(game);
    stagePedestal(game, 0, 99);
    stagePedestal(game, 2, 99);
    stagePedestal(game, 4, 99);
    game.garden.update(0.05, 1);
    game.cameraOverride = {
      pos: [g.x + 5.5, g.y + 4.6, g.z - 4.5],
      look: [g.x - 2.5, g.y + 2.4, g.z + 2.5],
    };
    game.hud.setHearts(2);
    game.hud.setGoal(6, 3);
    game.hud.toast('A pergola grown from seeds, not stacked', LONG);
    game.hud.hint('Cloud blocks drift upward. Stonefruit holds the rest still.');
    return;
  }
  if (name === 'fall') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 3;
    game.inventory.rare = 3;
    game.run.hearts = 2;
    game.run.falls = 1;
    game.run.time = 274;
    stageUndersideGlow(game, 14);
    game.player.pos = { x: g.x + 10, y: -4, z: g.z + 12 };
    game.player.vel.y = 0;
    game.cameraOverride = {
      pos: [g.x + 27, -17, g.z + 25],
      look: [g.x + 1, 15, g.z + 1],
    };
    game.hud.setHearts(2, true);
    game.hud.setGoal(3, 0);
    game.hud.toast('You fell into the clouds — 2 hearts left', LONG);
    game.hud.hint('Fall off the island and you lose a heart. Three falls ends the run.');
    return;
  }
  // start
  game.mode = MODE.TITLE;
  game.cameraOverride = {
    pos: [g.x + 28, 26, g.z + 30],
    look: [g.x + 4, 21, g.z - 1],
  };
  game.hud.showTitle(game.best);
}
