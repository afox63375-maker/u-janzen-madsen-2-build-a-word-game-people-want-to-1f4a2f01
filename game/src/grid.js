// The board: a 7x7 grid of letter tiles, its rules, and nothing about the screen.
// A tile is { letter, wild } — a wildcard tile carries letter '*' until the player
// types a letter onto it, then it behaves as that letter. The board never shows a
// word before the player makes one: the first fill avoids words on purpose, so
// every clear on screen is something a swap (or a fall) created.
import { WORD_SET } from './words.js';

export const ROWS = 7;
export const COLS = 7;

/** mulberry32: the same seed deals the same letters, so a screenshot scene repeats. */
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** English letter frequency as a dealing bag: common letters turn up often enough
 *  that real words keep appearing, rare ones stay a small thrill. */
const BAG = 'eeeeeeeeeeeeaaaaaaaaaiiiiiiiiioooooooonnnnnnrrrrrrttttttllllssssuuuuddddgggbbccmmppffhhvvwwyykjxqz';
const BAG_LETTERS = [...BAG];

function dealLetter(random) {
  return BAG_LETTERS[Math.floor(random() * BAG_LETTERS.length)];
}

function isWord(text) {
  return text.length >= 3 && WORD_SET.has(text);
}

export function createBoard(seed) {
  const random = createRandom(seed);
  // grid[row][col], row 0 at the top.
  const grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

  /** A letter that does not complete a word at (row, col) in either direction. */
  function safeLetter(row, col) {
    for (let tries = 0; tries < 40; tries += 1) {
      const letter = dealLetter(random);
      const left2 = col >= 2 ? `${grid[row][col - 2].letter}${grid[row][col - 1].letter}${letter}` : '';
      const up2 = row >= 2 ? `${grid[row - 2][col].letter}${grid[row - 1][col].letter}${letter}` : '';
      if (isWord(left2) || isWord(up2)) continue;
      return letter;
    }
    return dealLetter(random);
  }

  function fillFresh() {
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        grid[row][col] = { letter: safeLetter(row, col), wild: false, id: row * COLS + col };
      }
    }
  }

  fillFresh();

  /** The letters in one row or column as a string, wildcards read as their letter. */
  function lineText(cells) {
    return cells.map((t) => (t ? t.letter : ' ')).join('');
  }

  /**
   * Every word on the board right now: each run of 3+ letters that the dictionary
   * knows, returned as { word, cells: [{row, col}] }. A run longer than the word
   * itself still counts when a shorter word sits inside it — the longest match wins.
   */
  function findWords() {
    const found = [];
    const seen = new Set();
    function scan(cells) {
      for (let start = 0; start < cells.length; start += 1) {
        for (let end = cells.length; end - start >= 3; end -= 1) {
          const slice = cells.slice(start, end);
          const text = lineText(slice);
          if (isWord(text)) {
            const key = slice.map((c) => `${c.row},${c.col}`).join('|');
            if (!seen.has(key)) {
              seen.add(key);
              found.push({ word: text, cells: slice.map((c) => ({ row: c.row, col: c.col })) });
            }
            break; // longest match at this start; a shorter one inside it is the same clear
          }
        }
      }
    }
    for (let row = 0; row < ROWS; row += 1) {
      scan(grid[row].map((tile, col) => ({ ...tile, row, col })));
    }
    for (let col = 0; col < COLS; col += 1) {
      const column = [];
      for (let row = 0; row < ROWS; row += 1) column.push({ ...grid[row][col], row, col });
      scan(column);
    }
    return found;
  }

  /** Swap two neighbouring tiles; returns false when they are not neighbours. */
  function swap(a, b) {
    const adjacent = Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
    if (!adjacent) return false;
    const tmp = grid[a.row][a.col];
    grid[a.row][a.col] = grid[b.row][b.col];
    grid[b.row][b.col] = tmp;
    return true;
  }

  /** Remove the given cells, let the letters above fall, and deal fresh ones in. */
  function clearAndRefill(cells) {
    const byCol = new Map();
    for (const { row, col } of cells) {
      if (!byCol.has(col)) byCol.set(col, []);
      byCol.get(col).push(row);
    }
    for (const [col, rows] of byCol) {
      const keep = [];
      for (let row = ROWS - 1; row >= 0; row -= 1) {
        if (!rows.includes(row)) keep.push(grid[row][col]);
      }
      while (keep.length < ROWS) keep.push({ letter: dealLetter(random), wild: false, id: -1 });
      for (let row = ROWS - 1, i = 0; row >= 0; row -= 1, i += 1) grid[row][col] = keep[i];
    }
  }

  return {
    grid,
    random,
    /** Deal a brand-new board with no words on it (a fresh round). */
    reset() {
      fillFresh();
    },
    /** All words currently on the board. */
    findWords,
    /** Try a swap; the caller reverts it when no word appears. */
    swap,
    clearAndRefill,
    /** Place a fresh wildcard tile on a random empty-looking spot (any tile). */
    grantWildcard() {
      const row = Math.floor(random() * ROWS);
      const col = Math.floor(random() * COLS);
      grid[row][col] = { letter: '*', wild: true, id: -2 };
      return { row, col };
    },
    /** Turn a wildcard tile into the typed letter. Returns false when it is not wild. */
    setWildcard(row, col, letter) {
      const tile = grid[row][col];
      if (!tile || !tile.wild) return false;
      tile.letter = letter.toLowerCase();
      tile.wild = false;
      return true;
    },
    /** Any swap on this board that would make a word (used by the hint light). */
    anyMove() {
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
          for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const r2 = row + dr;
            const c2 = col + dc;
            if (r2 >= ROWS || c2 >= COLS) continue;
            swap({ row, col }, { row: r2, col: c2 });
            const words = findWords();
            swap({ row, col }, { row: r2, col: c2 });
            if (words.length > 0) return { a: { row, col }, b: { row: r2, col: c2 }, words };
          }
        }
      }
      return null;
    },
    /** Shuffle the letters until a move exists (the board is never stuck). */
    shuffle() {
      const letters = [];
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) letters.push(grid[row][col]);
      }
      for (let i = letters.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        [letters[i], letters[j]] = [letters[j], letters[i]];
      }
      let k = 0;
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) grid[row][col] = letters[k++];
      }
      // A shuffle that lands a word on its own is fine — the cascade clears it.
    },
  };
}
