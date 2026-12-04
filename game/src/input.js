// Input: mouse and keyboard, both driving the same three verbs — pick a tile,
// swap it with a neighbour, or type a letter onto a wildcard.
// Mouse: click a tile to pick it, click a neighbour to swap; or press on a tile
// and drag toward a neighbour. Keyboard: arrows move the cursor, Enter or Space
// picks a tile, then an arrow swaps it that way, Escape drops the pick. While a
// wildcard is picked, typing a letter sets it.
import { COLS, ROWS } from './grid.js';

export const ACTION_START = 1; // start / play again
export const ACTION_PAUSE = 2; // pause or resume
export const ACTION_HINT = 4; // light up one working swap

export function createInput(boardEl, onTile) {
  let cursor = { row: 3, col: 3 };
  let picked = null; // { row, col } or null
  let actions = 0;
  let dragFrom = null;
  let typedLetter = null;

  function tileFromEvent(event) {
    const el = event.target.closest('[data-row]');
    if (!el) return null;
    return { row: Number(el.dataset.row), col: Number(el.dataset.col) };
  }

  function neighbours(a, b) {
    return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
  }

  function pick(tile) {
    picked = tile;
    cursor = tile;
    onTile({ type: 'pick', tile });
  }

  function trySwap(a, b) {
    if (!neighbours(a, b)) return;
    picked = null;
    onTile({ type: 'swap', a, b });
  }

  boardEl.addEventListener('pointerdown', (event) => {
    const tile = tileFromEvent(event);
    if (!tile) return;
    dragFrom = tile;
    event.preventDefault();
  });
  boardEl.addEventListener('pointerup', (event) => {
    const tile = tileFromEvent(event);
    if (!tile || !dragFrom) return;
    const from = dragFrom;
    dragFrom = null;
    if (from.row === tile.row && from.col === tile.col) {
      if (picked && picked.row === tile.row && picked.col === tile.col) {
        picked = null;
        onTile({ type: 'unpick', tile });
      } else if (picked && neighbours(picked, tile)) {
        trySwap(picked, tile);
      } else {
        pick(tile);
      }
    } else if (neighbours(from, tile)) {
      trySwap(from, tile);
    }
  });
  boardEl.addEventListener('pointerleave', () => { dragFrom = null; });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (arrows[event.code]) {
      const [dr, dc] = arrows[event.code];
      if (picked) {
        const to = { row: picked.row + dr, col: picked.col + dc };
        if (to.row >= 0 && to.row < ROWS && to.col >= 0 && to.col < COLS) trySwap(picked, to);
      } else {
        cursor = {
          row: Math.min(ROWS - 1, Math.max(0, cursor.row + dr)),
          col: Math.min(COLS - 1, Math.max(0, cursor.col + dc)),
        };
        onTile({ type: 'cursor', tile: cursor });
      }
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      if (picked) {
        picked = null;
        onTile({ type: 'unpick', tile: cursor });
      } else {
        pick(cursor);
      }
      event.preventDefault();
      return;
    }
    if (event.code === 'Escape') {
      picked = null;
      onTile({ type: 'unpick', tile: cursor });
      return;
    }
    if (event.code === 'KeyP') {
      actions |= ACTION_PAUSE;
      return;
    }
    if (event.code === 'KeyH') {
      actions |= ACTION_HINT;
      return;
    }
    if (/^Key[A-Z]$/.test(event.code) && picked) {
      typedLetter = event.code.slice(3).toLowerCase();
      onTile({ type: 'letter', tile: picked, letter: typedLetter });
    }
  });
  window.addEventListener('blur', () => { dragFrom = null; });

  // Clicking anywhere on the page's start / end panels starts or restarts the game.
  document.addEventListener('keydown', (event) => {
    if ((event.code === 'Enter' || event.code === 'Space') && !event.repeat) actions |= ACTION_START;
  });

  return {
    get cursor() { return cursor; },
    get picked() { return picked; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A letter typed onto a picked tile since the last call (wildcard entry). */
    takeLetter() {
      const letter = typedLetter;
      typedLetter = null;
      return letter;
    },
    reset() {
      cursor = { row: 3, col: 3 };
      picked = null;
      dragFrom = null;
    },
  };
}
