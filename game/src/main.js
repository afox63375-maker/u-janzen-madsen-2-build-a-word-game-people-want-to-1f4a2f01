// Word Cascade: the loop that ties board, score and screen together.
// Screens: start (how to play) → play (3-minute round) → end (final score).
// A swap that makes no word shakes and comes back; one that makes a word clears
// it, new letters fall, and any word the fall makes clears too — a chain, with
// the combo multiplier rising each step. Every 5th word earns a wildcard tile.
//
// ?seed=N fixes the deal. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it and sets window.__shotReady.
import { createBoard } from './grid.js';
import { createScore, ROUND_SECONDS, WORDS_PER_WILDCARD } from './score.js';
import { ACTION_HINT, ACTION_PAUSE, ACTION_START, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const root = document.getElementById('app');
const board = createBoard(seed);
const score = createScore();
const renderer = createRenderer(root);
const input = createInput(document.getElementById('board'), onTile);

const state = {
  screen: 'start', // start | play | paused | end
  score: 0,
  timeLeft: ROUND_SECONDS,
  combo: 1,
  wordsCleared: 0,
  wildcards: 0,
  bestWord: { word: '', points: 0 },
  bestCombo: 1,
  wordsToWildcard: WORDS_PER_WILDCARD,
  found: [],
};

let busy = false; // a cascade is animating; input waits
let lastTick = 0;

function syncState() {
  state.score = score.total;
  state.wordsCleared = score.wordsCleared;
  state.bestWord = score.bestWord;
  state.bestCombo = score.bestCombo;
  state.wordsToWildcard = score.wordsToWildcard;
  state.found = score.found;
}

function paintAll() {
  syncState();
  renderer.paintBoard(board.grid);
  renderer.paintHud(state);
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Resolve a swap: swap, look for words, and if there are none, shake and swap
 * back. If there are words, clear them in waves — each wave is one combo step —
 * until the board is quiet.
 */
async function resolveSwap(a, b) {
  if (busy || state.screen !== 'play') return;
  busy = true;
  if (!board.swap(a, b)) {
    busy = false;
    return;
  }
  paintAll();
  let words = board.findWords();
  if (words.length === 0) {
    renderer.shake([a, b]);
    await sleep(300);
    board.swap(a, b);
    paintAll();
    busy = false;
    return;
  }
  let combo = 1;
  while (words.length > 0) {
    const cells = [];
    const seen = new Set();
    for (const word of words) {
      for (const cell of word.cells) {
        const key = `${cell.row},${cell.col}`;
        if (!seen.has(key)) {
          seen.add(key);
          cells.push(cell);
        }
      }
    }
    for (const word of words) {
      const banked = score.bank(word.word, combo);
      if (banked.earnsWildcard) {
        state.wildcards += 1;
        const spot = board.grantWildcard();
        renderer.setHintLine(`Wildcard earned! A ★ tile appeared — click it and type a letter.`);
        void spot;
      }
    }
    const first = words[0];
    renderer.flash(cells);
    renderer.floatScore(cells, `+${words.reduce((sum, w) => sum + score.wordPoints(w.word, combo), 0)} ${first.word.toUpperCase()}`);
    renderer.announce(`${words.map((w) => w.word.toUpperCase()).join(', ')} cleared, combo ×${combo}.`);
    await sleep(420);
    renderer.unflash();
    board.clearAndRefill(cells);
    paintAll();
    combo += 1;
    state.combo = combo;
    words = board.findWords();
    if (words.length > 0) await sleep(120);
  }
  state.combo = 1;
  paintAll();
  // A board with no move at all is reshuffled, never left stuck.
  if (!board.anyMove()) {
    board.shuffle();
    renderer.setHintLine('No moves left — the board shuffled itself.');
    paintAll();
  }
  busy = false;
}

function onTile(event) {
  if (state.screen !== 'play') return;
  if (event.type === 'pick') {
    renderer.markPicked(event.tile);
    const tile = board.grid[event.tile.row][event.tile.col];
    if (tile.wild) renderer.setHintLine('Wildcard picked — type any letter to set it.');
  } else if (event.type === 'unpick') {
    renderer.markPicked(null);
  } else if (event.type === 'cursor') {
    renderer.markCursor(event.tile);
  } else if (event.type === 'swap') {
    renderer.markPicked(null);
    resolveSwap(event.a, event.b);
  } else if (event.type === 'letter') {
    const tile = board.grid[event.tile.row][event.tile.col];
    if (tile.wild && board.setWildcard(event.tile.row, event.tile.col, event.letter)) {
      state.wildcards = Math.max(0, state.wildcards - 1);
      renderer.setHintLine(`Wildcard set to ${event.letter.toUpperCase()} — now swap it into a word.`);
      renderer.markPicked(null);
      paintAll();
    }
  }
}

function startGame() {
  board.reset();
  score.reset();
  state.timeLeft = ROUND_SECONDS;
  state.combo = 1;
  state.wildcards = 0;
  state.screen = 'play';
  lastTick = performance.now();
  input.reset();
  renderer.hideOverlays();
  renderer.clearMarks();
  renderer.setHintLine('Swap two neighbouring tiles to spell a word of 3+ letters.');
  renderer.announce('Playing. Three minutes. Swap tiles to spell words.');
  paintAll();
}

function endGame() {
  state.screen = 'end';
  state.timeLeft = 0;
  syncState();
  renderer.showEnd(state);
  renderer.announce(`Time! Final score ${state.score}, ${state.wordsCleared} words.`);
  try {
    const best = Number.parseInt(window.localStorage.getItem('word-cascade.best') ?? '0', 10) || 0;
    if (state.score > best) window.localStorage.setItem('word-cascade.best', String(state.score));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function frame(now) {
  requestAnimationFrame(frame);
  const actions = input.takeActions();
  if (actions & ACTION_START && (state.screen === 'start' || state.screen === 'end')) startGame();
  if (actions & ACTION_PAUSE) {
    if (state.screen === 'play') {
      state.screen = 'paused';
      renderer.showPause(true);
      renderer.announce('Paused.');
    } else if (state.screen === 'paused') {
      state.screen = 'play';
      renderer.showPause(false);
      lastTick = performance.now();
      renderer.announce('Playing.');
    }
  }
  if (actions & ACTION_HINT && state.screen === 'play') {
    const move = board.anyMove();
    if (move) {
      renderer.markHint([move.a, move.b]);
      renderer.setHintLine(`Hint: swap those two tiles to spell ${move.words[0].word.toUpperCase()}.`);
    } else {
      renderer.setHintLine('No move found — the board will shuffle.');
    }
  }
  if (state.screen === 'play' && !busy) {
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      endGame();
    } else {
      renderer.paintHud(state);
    }
  } else {
    lastTick = now;
  }
}

function runShot(name) {
  const scene = stageShot(name, board, score, state);
  syncState();
  renderer.paintBoard(board.grid);
  renderer.paintHud(state);
  if (scene.screen === 'start') renderer.showStart();
  else if (scene.screen === 'end') renderer.showEnd(state);
  else renderer.hideOverlays();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => { window.__shotReady = true; });
  });
}

function runGame() {
  document.getElementById('start-btn').addEventListener('click', startGame);
  document.getElementById('again-btn').addEventListener('click', startGame);
  document.getElementById('resume-btn').addEventListener('click', () => {
    state.screen = 'play';
    renderer.showPause(false);
    lastTick = performance.now();
  });
  renderer.showStart();
  paintAll();
  renderer.announce('Word Cascade. Press Enter or click Start to play.');
  requestAnimationFrame(frame);
}

// A small handle for local testing (and for the shot scenes): the real game never
// needs it, and nothing in the page calls it on its own.
window.__game = {
  state,
  board,
  score,
  startGame,
  endGame,
  resolveSwap,
  paintAll,
};

if (shot) runShot(shot);
else runGame();
