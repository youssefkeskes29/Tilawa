/**
 * Split a verse into the words to DISPLAY and their comparison KEYS.
 *
 * display: the Uthmani words, verbatim, split on spaces. Standalone tokens with no
 *          Arabic letter are dropped (the rub' el hizb ۞, the sajda ۩, and the pause
 *          marks ۖ ۗ ۚ ۛ … that Tanzil writes as separate tokens): they are not
 *          pronounced, so they cannot be compared with a transcript.
 * compare: one key per displayed word (same length, same order).
 *
 * How the key is built (see alignment/normalize.ts for the details):
 *   - The key comes from the Uthmani word (`uthmaniWordKey`), because only the Uthmani
 *     text knows where the dagger alef / small waw / small yeh are. These become
 *     "optional letters", so « ٱلْعَٰلَمِينَ » matches the model's « العالمين », and
 *     « ٱلرَّحْمَٰنِ » matches « الرحمن ». Tanzil's text_clean drops the dagger alef
 *     (« العلمين »), so a key taken from text_clean alone would make a perfect
 *     recitation of 1:2 fail on « العالمين ».
 *   - text_clean is used as a CROSS-CHECK: when it has the same number of words, each
 *     word must give the same plain normalization as the Uthmani word. If one does
 *     not, the text_clean word (normalized) is used as the key for that word.
 *   - When the word counts differ, the Uthmani keys are used alone ("fallback").
 */
import type { Verse } from '../contracts';
import { hasArabicLetter, normalizeArabic, uthmaniWordKey } from '../alignment/normalize';

export type WordKeySource =
  /** text_clean has the same word count and agrees word by word. */
  | 'uthmani-verified'
  /** Same count, but at least one word disagreed: that word's key comes from text_clean. */
  | 'clean-override'
  /** Word counts differ (or no text_clean): Uthmani keys only. */
  | 'uthmani-fallback';

export interface WordSplit {
  display: string[];
  compare: string[];
  source: WordKeySource;
  /** Indices of the words whose key was taken from text_clean. */
  cleanOverrides: number[];
}

function words(text: string): string[] {
  return text.split(/\s+/).filter(hasArabicLetter);
}

/** Same as `splitVerseWords`, plus where the keys came from (used by the tests and the Lab). */
export function splitVerseWordsDetailed(verse: Verse): WordSplit {
  const display = words(verse.text);
  const compare = display.map(uthmaniWordKey);
  const clean = words(verse.textClean ?? '');
  if (clean.length !== display.length) {
    return { display, compare, source: 'uthmani-fallback', cleanOverrides: [] };
  }
  const cleanOverrides: number[] = [];
  for (let i = 0; i < display.length; i++) {
    const cleanKey = normalizeArabic(clean[i]);
    if (normalizeArabic(display[i]) !== cleanKey) {
      compare[i] = cleanKey;
      cleanOverrides.push(i);
    }
  }
  return {
    display,
    compare,
    source: cleanOverrides.length ? 'clean-override' : 'uthmani-verified',
    cleanOverrides,
  };
}

/**
 * Words to display and their comparison keys; both arrays have the same length.
 *
 * NOTE on `compare`: a key is NOT display text. It may contain these marker code points,
 * each standing for a choice of spelling (see alignment/normalize.ts):
 *   U+0670 (dagger alef)  = optional ا
 *   U+06E5 (small waw)    = optional و
 *   U+06E6 (small yeh)    = optional ي
 *   U+E000 (private use)  = و or ا (waw seat of an alef, « ٱلصَّلَوٰةَ »)
 * Use `keyDefault`, `expandKey` or `keyMatches` to read a key, and the alignment's
 * `normalizedExpected` for a readable normalized form.
 */
export function splitVerseWords(verse: Verse): { display: string[]; compare: string[] } {
  const { display, compare } = splitVerseWordsDetailed(verse);
  return { display, compare };
}
