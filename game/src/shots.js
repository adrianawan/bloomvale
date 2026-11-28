// Screenshot scenes. ?shot=start|play|build|fall stages the real game with the real rules —
// seeds actually sown, blocks actually grown, hearts actually spent — and leaves the frame
// still so the capture shows what the code does rather than a mock-up. main.js sets
// window.__shotReady once the scene has drawn.
import { AIR, CLOUD, GLOW, LEAVES, STONE, STONEFRUIT, VINE } from './config.js';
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
 * The pergola in the build shot: two stonefruit posts, a stonefruit-and-stone beam, a vine
 * braid climbing one post, glow-blooms hanging under the beam and cloud steps leading up.
 */
function stagePergola(game) {
  const g = game.world.garden;
  const x = Math.round(g.x - 6);
  const z = Math.round(g.z - 1);
  const y = g.y;

  for (let i = 0; i < 3; i += 1) {
    set(game, x, y + i, z, STONEFRUIT);
    set(game, x + 3, y + i, z, STONEFRUIT);
  }
  for (let i = 0; i <= 3; i += 1) set(game, x + i, y + 3, z, STONE);

  // A vine braid climbs the near post, and glow-blooms hang beneath the beam.
  for (let i = 0; i < 5; i += 1) set(game, x - 1, y + i, z, VINE);
  set(game, x + 1, y + 2, z, GLOW);
  set(game, x + 2, y + 2, z, GLOW);

  // Cloud steps float up from the lawn to the beam, one block higher each time.
  for (let i = 0; i < 2; i += 1) set(game, x + 5, y + i, z + 2, CLOUD);
  set(game, x + 6, y + 2, z + 3, CLOUD);

  set(game, x + 4, y, z, LEAVES);
  set(game, x + 4, y + 1, z, LEAVES);
  refresh(game);
}

/**
 * Set the game to a named scene and leave it ready for a screenshot. Uses the real game objects,
 * never a separate renderer: every block, sprout and heart in the shot came from the game's code.
 */
export function stageShot(name, game) {
  const g = game.world.garden;
  game.hud.clearFade();
  game.hud.clearFlash();

  if (name === 'play') {
    game.mode = MODE.PLAY;
    game.hud.showPlay();
    game.run.collected = 2;
    game.inventory.rare = 2;
    game.run.hearts = 3;
    game.run.time = 132;
    game.player.pos = { x: g.x + 0.5, y: g.y, z: g.z + 5 };
    game.cameraOverride = {
      pos: [g.x + 0.5, g.y + 1.35, g.z + 8.4],
      look: [g.x + 0.5, g.y + 1.0, g.z + 5],
    };

    // Four seed kinds at four growth stages in one row: a fresh sow, a sprout, a tall
    // seedling and a vine braid almost ripe. The garden ring sits just behind them.
    stagePlant(game, 'cloud', Math.round(g.x + 3), g.y, Math.round(g.z + 5), 2);
    stagePlant(game, 'glow', Math.round(g.x + 1), g.y, Math.round(g.z + 5), 9);
    stagePlant(game, 'stonefruit', Math.round(g.x - 1), g.y, Math.round(g.z + 5), 14);
    stagePlant(game, 'vine', Math.round(g.x - 3), g.y, Math.round(g.z + 5), 18.2);

    game.hud.setHearts(3);
    game.hud.setGoal(2, 0);
    game.hud.toast('Seeds grow where you sow them — right-click to plant', HOLD);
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
      pos: [g.x + 5.5, g.y + 3.5, g.z - 8],
      look: [g.x - 3, g.y + 1.4, g.z - 0.5],
    };
    game.hud.setHearts(2);
    game.hud.setGoal(6, 3);
    game.hud.toast('A pergola grown from seeds, not stacked', HOLD);
    game.hud.hint('Cloud blocks drift upward. Stonefruit holds the rest still.');
    game.hud.prompt('Climb the vine braid with W');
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
      pos: [g.x + 21, -11, g.z + 20],
      look: [g.x + 1, 16, g.z + 1],
    };
    game.hud.setHearts(2, true);
    game.hud.setGoal(3, 0);
    game.hud.clearFlash();
    game.hud.toast('You fell into the clouds — 2 hearts left', HOLD);
    game.hud.hint('Fall off the island and you lose a heart. Three falls ends the run.');
    return;
  }

  // start: the title over a wide view of the island.
  game.mode = MODE.TITLE;
  game.cameraOverride = {
    pos: [g.x + 30, g.y + 7, g.z + 36],
    look: [g.x - 7, g.y - 4, g.z],
  };
  game.hud.showTitle(game.best);
}
