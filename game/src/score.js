// Scoring: what a cleared word is worth, and when the next wildcard is earned.
// A word pays its letters' points, times its length, times the cascade combo, so a
// long word found in a chain is worth far more than a short word found on its own.
import { LETTER_POINTS } from './words.js';

/** Words cleared since the last wildcard was earned; 5 earns the next one. */
export const WORDS_PER_WILDCARD = 5;
/** A round lasts three minutes. */
export const ROUND_SECONDS = 180;

export function createScore() {
  let total = 0;
  let wordsCleared = 0;
  let bestWord = { word: '', points: 0 };
  let bestCombo = 1;
  const found = []; // words this round, newest last, for the word bank panel

  /** Points for one word cleared at this combo depth (1 = the swap itself). */
  function wordPoints(word, combo) {
    let letters = 0;
    for (const ch of word) letters += LETTER_POINTS[ch] ?? 1;
    return letters * word.length * combo;
  }

  return {
    get total() { return total; },
    get wordsCleared() { return wordsCleared; },
    get bestWord() { return bestWord; },
    get bestCombo() { return bestCombo; },
    get found() { return found; },
    /** Words still to clear before the next wildcard (0 means one is due). */
    get wordsToWildcard() { return WORDS_PER_WILDCARD - (wordsCleared % WORDS_PER_WILDCARD); },
    wordPoints,
    /**
     * Bank a cleared word. Returns its points and whether this clear earns a
     * wildcard (every fifth word).
     */
    bank(word, combo) {
      const points = wordPoints(word, combo);
      total += points;
      wordsCleared += 1;
      if (combo > bestCombo) bestCombo = combo;
      if (points > bestWord.points) bestWord = { word, points };
      found.push({ word, points, combo });
      return { points, earnsWildcard: wordsCleared % WORDS_PER_WILDCARD === 0 };
    },
    reset() {
      total = 0;
      wordsCleared = 0;
      bestWord = { word: '', points: 0 };
      bestCombo = 1;
      found.length = 0;
    },
  };
}
