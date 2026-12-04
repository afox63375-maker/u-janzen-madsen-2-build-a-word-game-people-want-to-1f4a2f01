// Rendering: the board is real DOM buttons (big letters, readable at a glance),
// and every bit of feedback the rules promise is drawn here — the green flash on
// a found word, the points floating up from it, the shake of a swap that makes
// nothing, the word bank, the combo meter and the wildcard meter.
import { COLS, ROWS } from './grid.js';
import { LETTER_POINTS } from './words.js';

/** Tile colour by letter rarity: common letters are calm, rare ones are loud. */
export function rarityClass(letter) {
  const points = LETTER_POINTS[letter] ?? 1;
  if (points >= 8) return 'rare';
  if (points >= 4) return 'uncommon';
  if (points >= 3) return 'mid';
  return 'common';
}

export function createRenderer(root) {
  const boardEl = root.querySelector('#board');
  const scoreEl = root.querySelector('#score');
  const timeEl = root.querySelector('#time');
  const comboEl = root.querySelector('#combo');
  const wordsEl = root.querySelector('#words-found');
  const wordsCountEl = root.querySelector('#words-count');
  const wildEl = root.querySelector('#wild-meter');
  const bestEl = root.querySelector('#best-word');
  const hintEl = root.querySelector('#hint-line');
  const startOverlay = root.querySelector('#overlay-start');
  const endOverlay = root.querySelector('#overlay-end');
  const pauseOverlay = root.querySelector('#overlay-pause');
  const finalScoreEl = root.querySelector('#final-score');
  const finalWordsEl = root.querySelector('#final-words');
  const finalBestEl = root.querySelector('#final-best');
  const finalComboEl = root.querySelector('#final-combo');
  const statusEl = root.querySelector('#status');

  const tiles = [];
  for (let row = 0; row < ROWS; row += 1) {
    tiles[row] = [];
    for (let col = 0; col < COLS; col += 1) {
      const button = document.createElement('button');
      button.className = 'tile common';
      button.type = 'button';
      button.dataset.row = String(row);
      button.dataset.col = String(col);
      button.setAttribute('aria-label', `Tile row ${row + 1} column ${col + 1}`);
      const letter = document.createElement('span');
      letter.className = 'letter';
      const points = document.createElement('span');
      points.className = 'points';
      button.append(letter, points);
      boardEl.append(button);
      tiles[row][col] = { button, letter, points };
    }
  }

  function paintTile(row, col, tile) {
    const cell = tiles[row][col];
    cell.letter.textContent = tile.wild ? '★' : tile.letter.toUpperCase();
    cell.points.textContent = tile.wild ? '' : String(LETTER_POINTS[tile.letter] ?? 1);
    cell.button.className = `tile ${tile.wild ? 'wild' : rarityClass(tile.letter)}`;
    cell.button.setAttribute('aria-label', tile.wild
      ? `Wildcard tile row ${row + 1} column ${col + 1}: pick it and type a letter`
      : `Tile ${tile.letter.toUpperCase()} row ${row + 1} column ${col + 1}`);
  }

  function paintBoard(grid) {
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) paintTile(row, col, grid[row][col]);
    }
  }

  function mark(cells, className) {
    for (const { row, col } of cells) tiles[row][col].button.classList.add(className);
  }
  function unmark(className) {
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) tiles[row][col].button.classList.remove(className);
    }
  }

  function announce(message) {
    statusEl.textContent = message;
  }

  return {
    paintBoard,
    /** Green flash on the cells of a found word, then the caller clears them. */
    flash(cells) { mark(cells, 'clearing'); },
    unflash() { unmark('clearing'); },
    /** Shake both swapped tiles: the swap made no word and is coming back. */
    shake(cells) {
      mark(cells, 'shake');
      window.setTimeout(() => unmark('shake'), 320);
    },
    /** "+120 CAT" rising from the middle of the cleared word. */
    floatScore(cells, text) {
      const mid = cells[Math.floor(cells.length / 2)];
      const anchor = tiles[mid.row][mid.col].button;
      const bubble = document.createElement('div');
      bubble.className = 'float-score';
      bubble.textContent = text;
      anchor.append(bubble);
      window.setTimeout(() => bubble.remove(), 1100);
    },
    markPicked(tile) {
      unmark('picked');
      if (tile) tiles[tile.row][tile.col].button.classList.add('picked');
    },
    markCursor(tile) {
      unmark('cursor');
      tiles[tile.row][tile.col].button.classList.add('cursor');
    },
    markHint(cells) {
      unmark('hint');
      mark(cells, 'hint');
    },
    clearMarks() {
      unmark('picked');
      unmark('cursor');
      unmark('hint');
    },
    /** Score, clock, combo, word bank and wildcard meter, all in one pass. */
    paintHud(state) {
      scoreEl.textContent = String(state.score);
      const left = Math.max(0, Math.ceil(state.timeLeft));
      timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      timeEl.classList.toggle('low', left <= 30);
      comboEl.textContent = state.combo > 1 ? `COMBO ×${state.combo}` : 'COMBO ×1';
      comboEl.classList.toggle('hot', state.combo >= 3);
      wordsCountEl.textContent = String(state.wordsCleared);
      bestEl.textContent = state.bestWord.word
        ? `Best word: ${state.bestWord.word.toUpperCase()} (+${state.bestWord.points})`
        : 'Best word: —';
      wildEl.textContent = state.wildcards > 0
        ? `★ Wildcards ready: ${state.wildcards} — click one, type a letter`
        : `★ Next wildcard in ${state.wordsToWildcard} word${state.wordsToWildcard === 1 ? '' : 's'}`;
      wildEl.classList.toggle('ready', state.wildcards > 0);
      const recent = state.found.slice(-8).reverse();
      wordsEl.innerHTML = '';
      if (recent.length === 0) {
        const li = document.createElement('li');
        li.className = 'empty';
        li.textContent = 'No words yet — swap two tiles to spell one.';
        wordsEl.append(li);
      } else {
        for (const entry of recent) {
          const li = document.createElement('li');
          li.innerHTML = '';
          const word = document.createElement('strong');
          word.textContent = entry.word.toUpperCase();
          const pts = document.createElement('span');
          pts.textContent = `+${entry.points}${entry.combo > 1 ? ` ×${entry.combo}` : ''}`;
          li.append(word, pts);
          wordsEl.append(li);
        }
      }
    },
    setHintLine(text) { hintEl.textContent = text; },
    showStart() {
      startOverlay.hidden = false;
      endOverlay.hidden = true;
      pauseOverlay.hidden = true;
    },
    showEnd(state) {
      finalScoreEl.textContent = String(state.score);
      finalWordsEl.textContent = `${state.wordsCleared} words cleared`;
      finalBestEl.textContent = state.bestWord.word
        ? `Best word: ${state.bestWord.word.toUpperCase()} (+${state.bestWord.points})`
        : 'Best word: —';
      finalComboEl.textContent = `Best combo: ×${state.bestCombo}`;
      startOverlay.hidden = true;
      endOverlay.hidden = false;
      pauseOverlay.hidden = true;
    },
    showPause(show) { pauseOverlay.hidden = !show; },
    hideOverlays() {
      startOverlay.hidden = true;
      endOverlay.hidden = true;
      pauseOverlay.hidden = true;
    },
    announce,
  };
}
