// The HUD and the full-screen cards: hearts, the rare-seed goal pips, the eight-slot hotbar,
// toasts, the clock, and the title, pause, win and game-over panels. It reads state, never
// changes it.
import { GARDEN_SLOTS, HEARTS, HOTBAR } from './config.js';

const SCREENS = ['title', 'gameover', 'win', 'paused'];

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor() {
    this.hud = document.getElementById('hud');
    this.heartsEl = document.getElementById('hearts');
    this.countEl = document.getElementById('goal-count');
    this.pipsEl = document.getElementById('pips');
    this.clockEl = document.getElementById('clock');
    this.hotbarEl = document.getElementById('hotbar');
    this.toastEl = document.getElementById('toast');
    this.hintEl = document.getElementById('hint');
    this.handEl = document.getElementById('hand-name');
    this.flashEl = document.getElementById('flash');
    this.fadeEl = document.getElementById('fade');
    this.bestLine = document.getElementById('best-line');
    this.overStat = document.getElementById('over-stat');
    this.winStat = document.getElementById('win-stat');
    this.screens = {};
    for (const id of SCREENS) this.screens[id] = document.getElementById(id);
    this.toastTimer = 0;
    this.last = { goal: '', clock: '', hearts: -1, selected: -1 };
    this.buildHearts();
    this.buildPips();
    this.buildHotbar();
  }

  buildHearts() {
    this.heartsEl.innerHTML = '';
    this.heartEls = [];
    for (let i = 0; i < HEARTS; i += 1) {
      const heart = document.createElement('span');
      heart.className = 'heart';
      heart.textContent = '♥';
      this.heartsEl.appendChild(heart);
      this.heartEls.push(heart);
    }
  }

  buildPips() {
    this.pipsEl.innerHTML = '';
    this.pipEls = [];
    for (let i = 0; i < GARDEN_SLOTS; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.pipsEl.appendChild(pip);
      this.pipEls.push(pip);
    }
  }

  buildHotbar() {
    this.hotbarEl.innerHTML = '';
    this.slotEls = HOTBAR.map((item, index) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(index + 1);
      const icon = document.createElement('span');
      icon.className = `icon${item.seed ? ' seed' : ''}`;
      icon.style.background = item.color;
      const count = document.createElement('span');
      count.className = 'count';
      slot.append(key, icon, count);
      this.hotbarEl.appendChild(slot);
      return { slot, count };
    });
  }

  setVisible(on) {
    this.hud.classList.toggle('on', on);
  }

  setHearts(hearts, pop = false) {
    if (this.last.hearts === hearts && !pop) return;
    this.last.hearts = hearts;
    this.heartEls.forEach((el, i) => {
      const lost = i >= hearts;
      el.classList.toggle('lost', lost);
      el.classList.toggle('pop', lost && pop);
    });
  }

  setGoal(collected, bloomed) {
    const key = `${collected}:${bloomed}`;
    if (this.last.goal === key) return;
    this.last.goal = key;
    this.countEl.innerHTML = `<b>${collected}</b> / ${GARDEN_SLOTS} rare seeds · <b>${bloomed}</b> / ${GARDEN_SLOTS} bloomed`;
    this.pipEls.forEach((pip, i) => {
      pip.classList.toggle('bloomed', i < bloomed);
      pip.classList.toggle('picked', i >= bloomed && i < collected);
    });
  }

  setClock(seconds) {
    const text = formatTime(seconds);
    if (text === this.last.clock) return;
    this.last.clock = text;
    this.clockEl.textContent = text;
  }

  setHotbar(inventory) {
    if (this.last.selected === inventory.selected && this.last.counts === JSON.stringify(inventory.counts)) return;
    this.last.selected = inventory.selected;
    this.last.counts = JSON.stringify(inventory.counts);
    HOTBAR.forEach((item, i) => {
      const { slot, count } = this.slotEls[i];
      const held = inventory.count(item.id);
      slot.classList.toggle('active', inventory.selected === i);
      slot.classList.toggle('empty', held === 0);
      count.textContent = held > 0 ? String(held) : '';
    });
    this.handEl.textContent = HOTBAR[inventory.selected].name;
  }

  toast(text, milliseconds = 2400) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('show'), milliseconds);
  }

  hint(text) {
    if (this.hintEl.textContent !== text) this.hintEl.textContent = text;
  }

  screen(name) {
    for (const id of SCREENS) this.screens[id].classList.toggle('on', id === name);
  }

  showTitle(best) {
    this.bestLine.textContent = best > 0
      ? `Best bloom: ${formatTime(best)}`
      : 'Six rare seeds. One garden ring. Take your time.';
    this.screen('title');
    this.setVisible(false);
    this.clearFade();
  }

  showPlay() {
    this.screen(null);
    this.setVisible(true);
  }

  showPaused() {
    this.screen('paused');
  }

  showGameOver(collected, bloomed) {
    this.overStat.innerHTML = `Gathered <b>${collected}</b> of ${GARDEN_SLOTS} rare seeds · <b>${bloomed}</b> blooms grown`;
    this.screen('gameover');
    this.setVisible(false);
  }

  showWin(seconds, falls) {
    this.winStat.innerHTML = `Bloomed in <b>${formatTime(seconds)}</b> · fell ${falls} time${falls === 1 ? '' : 's'}`;
    this.screen('win');
    this.setVisible(false);
  }

  flash(strength = 0.55) {
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = String(strength);
    requestAnimationFrame(() => {
      this.flashEl.style.transition = 'opacity 520ms ease';
      this.flashEl.style.opacity = '0';
    });
  }

  clearFade() {
    this.fadeEl.style.opacity = '0';
  }

  fadeIn() {
    this.fadeEl.style.opacity = '1';
    requestAnimationFrame(() => { this.fadeEl.style.opacity = '0'; });
  }
}
