/**
 * Word alignment between the expected verse and the recognized transcript, and the
 * error rates WER / CER.
 *
 * Two word-equality rules are used, on purpose, for two different jobs:
 *
 * 1. STRICT equality (`keyMatches`, see normalize.ts): after normalization the
 *    recognized word is exactly one of the spellings the reference key stands for.
 *    It drives the DP alignment, the ops (match / substitute / delete / insert),
 *    `counts` and therefore WER = (S + D + I) / N. WER is the standard metric and
 *    is computed with this rule only, so it can be compared with published numbers.
 *
 * 2. NEAR-MATCH (`isNearMatch`): used ONLY to colour the verse (`wordStatus`). A word
 *    the DP labelled "substitute" is still shown as matched when
 *      - similarity = 1 - lev(chars) / max(length) >= 0.8, AND
 *      - both words have the same consonant skeleton (the letters left after removing
 *        the long-vowel / seat letters ا و ي).
 *    Why 0.8: it tolerates one differing letter in a word of 5+ letters (two in 10+),
 *    while short words, where one letter changes the meaning (« قال » / « قل »,
 *    similarity 0.67), are still flagged. Why the skeleton condition: the residual
 *    differences between Uthmani and modern spelling are long vowels and hamza seats
 *    (« يسلون » Uthmani vs « يسالون » modern), never consonants; a changed consonant
 *    (« يعلمون » / « تعلمون », or the measured « والين » for « والذين ») is a real
 *    error and stays flagged even when similarity is above 0.8.
 *    CTC doubled letters do not need this rule: normalization already collapses them.
 *
 * So a near-matched word is green on screen but still counts as one substitution in
 * WER. Its op stays type "substitute"; contracts.ts has no field to mark it.
 */
import type { AlignOp, AlignmentResult, Verse } from '../contracts';
import { splitVerseWords } from '../quran/words';
import { dpTable, levenshtein } from './levenshtein';
import { expandKey, hasArabicLetter, keyDefault, keyMatches, normalizeArabic, tokenizeArabic, uthmaniWordKey } from './normalize';

/** Character similarity threshold for the colouring near-match (see top of file). */
export const NEAR_MATCH_THRESHOLD = 0.8;

const VOWEL_SEAT_RE = /[\u0627\u0648\u064A]/g; // ا و ي

/** 1 - lev / max(len): 1 for identical strings, 0 for completely different ones. */
export function charSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein([...a], [...b]) / maxLen;
}

/** The spelling of `key` closest to `word` (fewest character edits). */
export function closestSpelling(key: string, word: string): string {
  let best = keyDefault(key);
  let bestD = Infinity;
  for (const v of expandKey(key)) {
    const d = levenshtein([...v], [...word]);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

/** Colouring-only near-match between a reference key and a normalized recognized word. */
export function isNearMatch(key: string, normalizedWord: string): boolean {
  if (keyMatches(key, normalizedWord)) return true;
  const v = closestSpelling(key, normalizedWord);
  if (v.replace(VOWEL_SEAT_RE, '') !== normalizedWord.replace(VOWEL_SEAT_RE, '')) return false;
  return charSimilarity(v, normalizedWord) >= NEAR_MATCH_THRESHOLD;
}

/** Reference words (Uthmani, clean or modern) → comparison keys. Tokens without letters are dropped. */
function toKeys(words: string[]): string[] {
  return words
    .flatMap((w) => w.split(/\s+/))
    .filter(hasArabicLetter)
    .map(uthmaniWordKey);
}

/**
 * Word error rate = (S + D + I) / N, N = number of reference words, with the strict
 * equality. The minimum S + D + I is exactly the Levenshtein distance between the two
 * word sequences. Convention when N = 0: 0 if the hypothesis is empty too, else 1.
 */
export function wordErrorRate(ref: string[], hyp: string[]): number {
  const r = toKeys(ref);
  const h = hyp.flatMap((w) => tokenizeArabic(w));
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return levenshtein(r, h, keyMatches) / r.length;
}

/**
 * Character error rate = character edit distance / number of reference characters,
 * on the normalized texts with the spaces removed (so a wrong word split is not
 * counted as an error). Same convention as WER when the reference is empty.
 */
export function charErrorRate(ref: string, hyp: string): number {
  const r = [...normalizeArabic(ref).replace(/ /g, '')];
  const h = [...normalizeArabic(hyp).replace(/ /g, '')];
  if (r.length === 0) return h.length === 0 ? 0 : 1;
  return levenshtein(r, h) / r.length;
}

/**
 * The DP table D of the word-level edit distance, for the worked example in the Lab.
 * Rows = words of `a` (reference), columns = words of `b` (hypothesis), both
 * normalized; D[a.length][b.length] is the number of word errors.
 * Example: a = « بسم الله الرحمن الرحيم », b = « بسم الله الرحيم » gives
 *   [[0,1,2,3],[1,0,1,2],[2,1,0,1],[3,2,1,1],[4,3,2,1]] → 1 error (« الرحمن » deleted).
 */
export function editDistanceMatrix(a: string[], b: string[]): number[][] {
  return dpTable(toKeys(a), b.flatMap((w) => tokenizeArabic(w)), keyMatches);
}

/**
 * Align the expected words with the recognized words.
 *
 * @param expectedDisplay words shown on screen (Uthmani), one per expected word
 * @param expectedCompare comparison key of each expected word, same length
 *        (from `splitVerseWords`; plain normalized words work too)
 * @param recognized      recognized words (raw transcript split on spaces)
 *
 * Steps:
 * 1. Normalize the recognized words (normalizeArabic), giving m tokens.
 * 2. Fill the DP table D (n+1 rows x m+1 columns) with the recurrence
 *      D[i][j] = min(D[i-1][j] + 1, D[i][j-1] + 1, D[i-1][j-1] + cost),
 *    cost = 0 when expected key i strictly matches recognized token j, else 1.
 * 3. Backtrace from (n, m) to (0, 0). At each cell we ask which move produced the
 *    value, and take the first that fits, in this order:
 *      - diagonal, if D[i][j] = D[i-1][j-1] + cost  → "match" (cost 0) or "substitute" (cost 1);
 *      - up,       if D[i][j] = D[i-1][j] + 1       → "delete": expected word i is missing;
 *      - left,     otherwise (D[i][j] = D[i][j-1] + 1) → "insert": recognized word j is extra.
 *    Preferring the diagonal on ties keeps each recognized word paired with an expected
 *    word when possible. The moves are collected backwards, then reversed. The path
 *    is optimal, so S + D + I along it equals D[n][m].
 * 4. WER = (S + D + I) / n; CER on the normalized texts; wordStatus with the near-match
 *    rule for colouring (see top of file).
 */
export function alignWords(expectedDisplay: string[], expectedCompare: string[], recognized: string[]): AlignmentResult {
  if (expectedDisplay.length !== expectedCompare.length) {
    throw new Error(`alignWords: display (${expectedDisplay.length}) and compare (${expectedCompare.length}) lengths differ`);
  }
  const keys = expectedCompare;
  // Normalized recognized tokens, remembering the raw word each came from.
  const recTokens: string[] = [];
  const recRaw: string[] = [];
  for (const raw of recognized) {
    const toks = tokenizeArabic(raw);
    for (const t of toks) {
      recTokens.push(t);
      recRaw.push(toks.length === 1 ? raw : t);
    }
  }
  const n = keys.length;
  const m = recTokens.length;

  // Step 2: DP table.
  const D = dpTable(keys, recTokens, keyMatches);

  // Step 3: backtrace.
  const ops: AlignOp[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const equal = keyMatches(keys[i - 1], recTokens[j - 1]);
      if (D[i][j] === D[i - 1][j - 1] + (equal ? 0 : 1)) {
        ops.push({
          type: equal ? 'match' : 'substitute',
          expected: expectedDisplay[i - 1],
          recognized: recRaw[j - 1],
          expectedIndex: i - 1,
          recognizedIndex: j - 1,
        });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && D[i][j] === D[i - 1][j] + 1) {
      ops.push({ type: 'delete', expected: expectedDisplay[i - 1], expectedIndex: i - 1 });
      i--;
    } else {
      ops.push({ type: 'insert', recognized: recRaw[j - 1], recognizedIndex: j - 1 });
      j--;
    }
  }
  ops.reverse();

  // Step 4: counts, per-word status, metrics.
  const counts = { match: 0, substitute: 0, delete: 0, insert: 0 };
  const wordStatus: AlignmentResult['wordStatus'] = new Array(n).fill('missing');
  const normalizedExpected: string[] = keys.map(keyDefault);
  for (const op of ops) {
    counts[op.type]++;
    if (op.expectedIndex === undefined) continue;
    const k = op.expectedIndex;
    if (op.type === 'match') {
      wordStatus[k] = 'matched';
      normalizedExpected[k] = recTokens[op.recognizedIndex!]; // the accepted spelling
    } else if (op.type === 'substitute') {
      const tok = recTokens[op.recognizedIndex!];
      if (isNearMatch(keys[k], tok)) {
        wordStatus[k] = 'matched';
        op.nearMatch = true; // green on screen, but still one substitution in WER
      } else {
        wordStatus[k] = 'substituted';
      }
      normalizedExpected[k] = closestSpelling(keys[k], tok);
    }
  }
  const errors = counts.substitute + counts.delete + counts.insert;
  const wer = n === 0 ? (m === 0 ? 0 : 1) : errors / n;
  const cer = charErrorRate(normalizedExpected.join(' '), recTokens.join(' '));

  return {
    ops,
    counts,
    expectedCount: n,
    recognizedCount: m,
    wer,
    cer,
    wordStatus,
    normalizedExpected,
    normalizedRecognized: recTokens,
    optionalPrefixWords: 0,
  };
}

/** The basmala in the spelling the model outputs, normalized (used only to detect the prefix by key). */
const BASMALA = tokenizeArabic('بسم الله الرحمن الرحيم');

/**
 * True when the verse is ayah 1 of a surah other than 1 (where the basmala IS the
 * ayah) and 9 (which has no basmala), and its first expected words are the basmala.
 * Tanzil's quran.json prefixes the basmala to ayah 1 of 112 surahs (« بِسْمِ ٱللَّهِ
 * ٱلرَّحْمَٰنِ ٱلرَّحِيمِ الٓمٓ » for 2:1); a reciter may or may not say it.
 */
function hasOptionalBasmala(verse: Verse, compare: string[]): boolean {
  if (verse.ayah !== 1 || verse.surah === 1 || verse.surah === 9) return false;
  if (compare.length <= BASMALA.length) return false;
  return BASMALA.every((w, i) => keyMatches(compare[i], w));
}

/**
 * Align one verse of the index with a recognized transcript.
 *
 * Optional basmala: for ayah 1 of surahs other than 1 and 9 whose text starts with
 * the basmala, the alignment is computed twice, with and without those 4 words, and
 * the one with fewer edits (S + D + I) is kept; on a tie the prefix is kept. When the
 * prefix is dropped, its words get wordStatus 'optional', they appear in no op and in
 * no count, they are excluded from N (WER and CER), and optionalPrefixWords = 4.
 * expectedCount is then the number of words actually compared (N); wordStatus and
 * normalizedExpected still have one entry per displayed word.
 */
export function alignVerse(verse: Verse, recognizedText: string): AlignmentResult {
  const { display, compare } = splitVerseWords(verse);
  return alignWithOptionalBasmala(display, compare, splitRecognized(recognizedText), hasOptionalBasmala(verse, compare));
}

/**
 * Align several consecutive verses (one recording) with one transcript. The expected
 * words of all verses are concatenated in order and aligned once, so a word said late
 * or early is not charged to the wrong verse boundary. `verseStarts[i]` is the index of
 * the first word of verses[i] in `wordStatus`; the optional basmala rule applies when
 * the range starts at ayah 1.
 */
export function alignRange(verses: Verse[], recognizedText: string): { alignment: AlignmentResult; verseStarts: number[] } {
  if (verses.length === 0) throw new Error('alignRange: no verses');
  const display: string[] = [];
  const compare: string[] = [];
  const verseStarts: number[] = [];
  let firstCompare: string[] = [];
  verses.forEach((v, i) => {
    const w = splitVerseWords(v);
    if (i === 0) firstCompare = w.compare;
    verseStarts.push(display.length);
    display.push(...w.display);
    compare.push(...w.compare);
  });
  const basmala = hasOptionalBasmala(verses[0], firstCompare);
  return { alignment: alignWithOptionalBasmala(display, compare, splitRecognized(recognizedText), basmala), verseStarts };
}

function splitRecognized(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function alignWithOptionalBasmala(display: string[], compare: string[], recognized: string[], basmala: boolean): AlignmentResult {
  const full = alignWords(display, compare, recognized);
  if (!basmala) return full;

  const p = BASMALA.length;
  const rest = alignWords(display.slice(p), compare.slice(p), recognized);
  const edits = (r: AlignmentResult) => r.counts.substitute + r.counts.delete + r.counts.insert;
  if (edits(rest) >= edits(full)) return full; // tie → keep the prefix

  return {
    ...rest,
    ops: rest.ops.map((op) => (op.expectedIndex === undefined ? op : { ...op, expectedIndex: op.expectedIndex + p })),
    wordStatus: [...new Array<'optional'>(p).fill('optional'), ...rest.wordStatus],
    normalizedExpected: [...compare.slice(0, p).map(keyDefault), ...rest.normalizedExpected],
    optionalPrefixWords: p,
  };
}
