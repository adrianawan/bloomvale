// The HUD and the full-screen cards: hearts, the rare-seed goal pips, the eight-slot hotbar, the
// contextual prompt, toasts, the clock, and the title, pause, win and game-over panels. The HUD
// only reads game state and draws it; it never changes the game.
import { BLOCKS, GARDEN_SLOTS, HEARTS, HOTBAR, SEEDS, SEED_MASTERY, SEED_TYPES } from './config.js';

const SCREENS = ['title', 'gameover', 'win', 'paused'];

const titleCase = (text) => text.charAt(0).toUpperCase() + text.slice(1);

function clock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.heartsEl = document.getElementById('hearts');
    this.countEl = document.getElementById('goal-count');
    this.pipsEl = document.getElementById('pips');
    this.clockEl = document.getElementById('clock');
    this.hotbarEl = document.getElementById('hotbar');
    this.toastEl = document.getElementById('toast');
    this.hintEl = document.getElementById('hint');
    this.handEl = document.getElementById('hand-name');
    this.promptEl = document.getElementById('prompt');
    this.flashEl = document.getElementById('flash');
    this.fadeEl = document.getElementById('fade');
    this.bestLine = document.getElementById('best-line');
    this.overStat = document.getElementById('over-stat');
    this.winStat = document.getElementById('win-stat');
    this.journalRowsEl = document.getElementById('journal-rows');
    this.journalCountEl = document.getElementById('journal-count');
    this.journalPlacesEl = document.getElementById('journal-places');

    this.screens = {};
    for (const id of SCREENS) this.screens[id] = document.getElementById(id);

    this.toastTimer = 0;
    this.last = {
      goal: '', clock: '', hearts: -1, selected: -1, counts: '', prompt: '', journal: '',
    };

    this.buildHearts();
    this.buildPips();
    this.buildHotbar();
    this.buildJournal();
  }

  buildHearts() {
    this.heartsEl.replaceChildren();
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
    this.pipsEl.replaceChildren();
    this.pipEls = [];
    for (let i = 0; i < GARDEN_SLOTS; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      this.pipsEl.appendChild(pip);
      this.pipEls.push(pip);
    }
  }

  /** Four seed pages, each a three-pip growth track: the twist has a visible scoreboard. */
  buildJournal() {
    this.journalRowsEl.replaceChildren();
    this.journalRows = SEED_TYPES.map((type) => {
      const row = document.createElement('div');
      row.className = 'jrow';

      const dot = document.createElement('span');
      dot.className = 'jdot';
      dot.style.background = SEEDS[type].color;

      const text = document.createElement('span');
      text.className = 'jtext';
      const name = document.createElement('b');
      name.textContent = SEEDS[type].name.replace(' seed', '');
      const grows = document.createElement('span');
      grows.textContent = ` → ${titleCase(BLOCKS[SEEDS[type].grows].name)}`;
      text.append(name, grows);

      const track = document.createElement('span');
      track.className = 'jpips';
      const pips = [];
      for (let i = 0; i < SEED_MASTERY; i += 1) {
        const pip = document.createElement('i');
        track.appendChild(pip);
        pips.push(pip);
      }

      row.append(dot, text, track);
      this.journalRowsEl.appendChild(row);
      return { row, pips, type };
    });
  }

  /** Update the journal only when something actually grew, was mastered or was discovered. */
  setJournal(grown, mastered, found, placesTotal) {
    const key = JSON.stringify([grown, mastered, found, placesTotal]);
    if (this.last.journal === key) return;
    this.last.journal = key;

    let complete = 0;
    for (const { row, pips, type } of this.journalRows) {
      const n = grown[type] ?? 0;
      const done = Boolean(mastered[type]) || n >= SEED_MASTERY;
      if (done) complete += 1;
      row.classList.toggle('done', done);
      pips.forEach((pip, i) => pip.classList.toggle('on', i < n));
    }
    this.journalCountEl.textContent = `${complete} / ${SEED_TYPES.length} pages`;
    const places = Object.keys(found ?? {}).length;
    this.journalPlacesEl.textContent = `Places found ${places} / ${placesTotal ?? 7}`;
  }

  buildHotbar() {
    this.hotbarEl.replaceChildren();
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
    this.root.classList.toggle('on', on);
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
    const text = clock(seconds);
    if (text === this.last.clock) return;
    this.last.clock = text;
    this.clockEl.textContent = text;
  }

  setHotbar(inventory) {
    const counts = JSON.stringify(inventory.counts);
    if (this.last.selected === inventory.selected && this.last.counts === counts) return;
    this.last.selected = inventory.selected;
    this.last.counts = counts;
    HOTBAR.forEach((item, i) => {
      const { slot, count } = this.slotEls[i];
      const held = inventory.count(item.id);
      slot.classList.toggle('active', inventory.selected === i);
      slot.classList.toggle('empty', held === 0);
      count.textContent = held > 0 ? String(held) : '';
    });
    this.handEl.textContent = HOTBAR[inventory.selected].name;
  }

  /** A one-line action hint under the crosshair ("press E to plant"). */
  prompt(text) {
    if (this.last.prompt === text) return;
    this.last.prompt = text;
    this.promptEl.textContent = text;
    this.promptEl.classList.toggle('show', text !== '');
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
      ? `Best bloom: ${clock(best)}`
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

  showGameOver(collected, bloomed, grown = 0, found = {}) {
    this.overStat.innerHTML = `Gathered <b>${collected}</b> of ${GARDEN_SLOTS} rare seeds · <b>${bloomed}</b> blooms · <b>${grown}</b> blocks grown`;
    this.overNote = document.querySelector('#gameover .over-note');
    if (this.overNote) this.overNote.textContent = `The vale still holds ${Object.keys(found).length} of 7 places you found. A gardener's work stays planted — grow again.`;
    this.screen('gameover');
    this.setVisible(false);
    this.prompt('');
  }

  showWin(seconds, falls, grown = 0, found = {}) {
    this.winStat.innerHTML = `Bloomed in <b>${clock(seconds)}</b> · fell ${falls} time${falls === 1 ? '' : 's'} · <b>${grown}</b> blocks grown · ${Object.keys(found).length} places found`;
    this.screen('win');
    this.setVisible(false);
    this.prompt('');
  }

  flash(strength = 0.55) {
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = String(strength);
    requestAnimationFrame(() => {
      this.flashEl.style.transition = 'opacity 520ms ease';
      this.flashEl.style.opacity = '0';
    });
  }

  /** Kill any flash or fade in flight. Screenshot scenes use this before the capture. */
  clearFlash() {
    this.flashEl.style.transition = 'none';
    this.flashEl.style.opacity = '0';
  }

  clearFade() {
    this.fadeEl.style.transition = 'none';
    this.fadeEl.style.opacity = '0';
  }

  fadeIn() {
    this.fadeEl.style.transition = 'none';
    this.fadeEl.style.opacity = '1';
    requestAnimationFrame(() => {
      this.fadeEl.style.transition = 'opacity 700ms ease';
      this.fadeEl.style.opacity = '0';
    });
  }
}
