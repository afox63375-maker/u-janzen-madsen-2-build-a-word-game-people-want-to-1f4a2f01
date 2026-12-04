// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh board — an autopilot that always takes a swap that
// spells a word — so the frame is what a short game really looks like, and the
// same seed always gives the same frame. No sleeps, no animation: the scenes
// run the swap logic straight through and leave the board mid-game.
import { WORDS_PER_WILDCARD } from './score.js';

/** One autopilot swap, resolved the way the game resolves it (waves included). */
function autoSwap(board, score, state) {
  const move = board.anyMove();
  if (!move) {
    board.shuffle();
    return false;
  }
  board.swap(move.a, move.b);
  let words = board.findWords();
  if (words.length === 0) {
    board.swap(move.a, move.b);
    return false;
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
        board.grantWildcard();
      }
    }
    board.clearAndRefill(cells);
    combo += 1;
    words = board.findWords();
  }
  return true;
}

/**
 * Set the board, score and state to the named scene and return the screen to
 * draw over it. Start is the title with the how-to-play panel; play is a round
 * in progress with words already banked; end is a finished round.
 */
export function stageShot(name, board, score, state) {
  state.screen = 'start';
  state.timeLeft = 180;
  state.combo = 1;
  state.wildcards = 0;
  if (name !== 'play' && name !== 'end') {
    return { screen: 'start' };
  }
  const targetWords = name === 'end' ? 14 : 6;
  let guard = 0;
  while (score.wordsCleared < targetWords && guard < 400) {
    autoSwap(board, score, state);
    guard += 1;
  }
  if (name === 'end') {
    state.screen = 'end';
    state.timeLeft = 0;
    return { screen: 'end' };
  }
  state.screen = 'play';
  state.timeLeft = 135; // 2:15 left — a round clearly in progress
  state.combo = 2;
  return { screen: 'play' };
}

export { WORDS_PER_WILDCARD };
