// Boot: read ?shot= (and ?seed=) for the screenshot scenes, build the game, then run the frame
// loop. Keeping the loop here means every other file can stay a plain, testable system.
import { Game, MODE } from './game.js';
import { stageShot } from './shots.js';

window.addEventListener('error', (event) => {
  document.title = `ERROR: ${event.message}`;
  window.__error = event.message;
});
window.addEventListener('unhandledrejection', (event) => {
  document.title = `REJECT: ${event.reason?.message || event.reason}`;
  window.__error = String(event.reason);
});

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 7;
const shot = params.get('shot');

const game = new Game(canvas, {
  seed,
  shot,
  mode: shot && shot !== 'start' ? MODE.PLAY : MODE.TITLE,
});
window.__game = game;

if (shot) {
  stageShot(shot, game);
  window.__shotReady = false;
}

let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.update(dt);
  game.render();
  frames += 1;
  if (shot && frames >= 3) window.__shotReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
