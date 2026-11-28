// Input: keyboard, mouse buttons, mouse look, pointer lock and the wheel. It only records what
// the gardener is doing and queues the one-shot presses; player.js and game.js decide what any
// of it means.
const CAPTURED = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyR', 'KeyM', 'KeyP', 'Escape', 'Enter',
]);

const DIGIT = /^Digit[1-9]$/;

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.locked = false;
    this.events = [];
    this.state = {
      forward: 0,
      strafe: 0,
      jump: false,
      sprint: false,
      dig: false,
      place: false,
      lookX: 0,
      lookY: 0,
    };
    this.bind();
  }

  bind() {
    window.addEventListener('keydown', (event) => {
      if (event.repeat) {
        this.refresh();
        return;
      }
      if (CAPTURED.has(event.code) || DIGIT.test(event.code)) event.preventDefault();
      this.keys.add(event.code);
      this.refresh();

      if (DIGIT.test(event.code)) this.events.push({ type: 'select', slot: Number(event.code.slice(5)) - 1 });
      else if (event.code === 'KeyE') this.events.push({ type: 'interact' });
      else if (event.code === 'KeyR') this.events.push({ type: 'restart' });
      else if (event.code === 'KeyM') this.events.push({ type: 'mute' });
      else if (event.code === 'KeyP') this.events.push({ type: 'pause' });
      else if (event.code === 'Escape') this.events.push({ type: 'escape' });
      else if (event.code === 'Space') this.events.push({ type: 'jump' });
      else if (event.code === 'Enter') this.events.push({ type: 'enter' });
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
      this.refresh();
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.state.dig = false;
      this.state.place = false;
      this.refresh();
    });

    this.canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) this.state.dig = true;
      if (event.button === 2) this.state.place = true;
      this.events.push({ type: 'click', button: event.button });
    });

    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.state.dig = false;
      if (event.button === 2) this.state.place = false;
    });

    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.state.lookX += event.movementX;
      this.state.lookY += event.movementY;
    });

    window.addEventListener('wheel', (event) => {
      if (event.deltaY === 0) return;
      this.events.push({ type: 'cycle', amount: event.deltaY > 0 ? 1 : -1 });
    }, { passive: true });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.events.push({ type: 'lock', locked: this.locked });
    });
  }

  refresh() {
    const down = (...codes) => codes.some((code) => this.keys.has(code));
    this.state.forward = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);
    this.state.strafe = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    this.state.jump = down('Space');
    this.state.sprint = down('ShiftLeft', 'ShiftRight');
  }

  requestLock() {
    if (this.locked) return;
    try {
      const result = this.canvas.requestPointerLock?.();
      // Chrome refuses a lock requested right after an unlock; swallowing that keeps the
      // console, and the game's own error banner, quiet.
      if (result && typeof result.catch === 'function') result.catch(() => {});
    } catch { /* pointer lock is unavailable in this browser */ }
  }

  releaseLock() {
    if (this.locked) document.exitPointerLock?.();
  }

  /** Take the mouse movement gathered since the last frame. */
  consumeLook() {
    const look = { x: this.state.lookX, y: this.state.lookY };
    this.state.lookX = 0;
    this.state.lookY = 0;
    return look;
  }

  /** Take the queued one-shot events. */
  consumeEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }
}
