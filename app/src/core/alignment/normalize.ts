/**
 * Arabic normalization used to COMPARE a recitation transcript with the Quran text.
 *
 * Nothing here is ever used to change the displayed Quran text: the screen shows
 * the Uthmani text verbatim (only the BOM is removed). These functions only build
 * comparison keys.
 *
 * Two kinds of strings are produced:
 *
 * 1. `normalizeArabic(text)` is applied to the RECOGNIZED text (and to any plain
 *    reference text). Steps, in this order:
 *      a. remove the BOM (U+FEFF);
 *      b. strip harakat and Quranic annotation marks (U+0610-061A, U+064B-065F,
 *         U+0670, U+06D6-06ED) and tatweel (U+0640): the same set as the Tilawi
 *         normalizer that the ASR decoder already applies;
 *      c. fold letter variants, as Tilawi does: أ إ آ ٱ → ا, ة → ه, ى → ي;
 *         and in addition (our choice): ؤ → و, ئ → ي, and the standalone hamza ء
 *         is removed. Hamza is written on different "seats" in the Uthmani script
 *         and in modern spelling (Uthmani « شَىْءٍ » vs modern « شيء »,
 *         « ءَامَنُوا۟ » vs « آمنوا »), and the CTC model is not reliable on it;
 *      d. collapse every run of the SAME letter to one letter ("ss" → "s").
 *         Why: a greedy CTC decoder only emits a doubled letter when the model
 *         happens to put a blank between the two frames, so doubled letters in its
 *         output are mostly decoding artefacts (measured on real clips: « والسسميع »,
 *         « بالحييااه », « لاا », « كالااعمي »). The same collapse is applied to BOTH
 *         sides, so the comparison stays fair. Cost, accepted and documented: a few
 *         genuine doubled spellings merge (« الله » and « اله » both become « اله »,
 *         « لله » becomes « له »), so an error that only drops a doubled letter is
 *         not detected. A greedy CTC transcript cannot show such an error reliably
 *         anyway;
 *      e. collapse whitespace.
 *
 * 2. `uthmaniWordKey(word)` is applied to ONE Uthmani word of the reference. It runs
 *    the same steps but keeps three marks as "optional letters":
 *      - U+0670 dagger alef  ٰ  = an alef that MAY be written. It is pronounced, the
 *        Uthmani rasm omits it, and modern spelling writes it in « العالمين » but not
 *        in « الرحمن », « ذلك », « هذا »;
 *      - U+06E5 small waw   ۥ  = a waw that MAY be written (« لَهُۥ » = « له »);
 *      - U+06E6/06E7 small yeh ۦ = a yeh that MAY be written (« يَسْتَحْىِۦ » = « يستحيي », « بِهِۦ » = « به »).
 *    Two "seat" spellings are resolved first:
 *      - waw directly followed by dagger alef (« ٱلصَّلَوٰةَ », « ٱلْحَيَوٰةِ »): the
 *        waw is a silent seat for the alef. Modern spelling writes an alef
 *        (« الصلاه »), the rasm / text_clean writes the waw (« الصلوه »): the key
 *        holds the marker U+E000 (private use) = "و or ا";
 *      - alef maqsura directly followed by dagger alef (« عَلَىٰ », « مُوسَىٰ »):
 *        modern spelling keeps the ى, so the dagger alef is dropped.
 *    A key therefore stands for a SMALL SET of spellings: `expandKey` lists them and
 *    `keyMatches` tests a normalized recognized word against that set. This is still
 *    exact string equality (against each accepted spelling), not a fuzzy match.
 */

/** Optional alef in a comparison key (the Uthmani dagger alef). */
export const OPTIONAL_ALEF = '\u0670';
/** Optional waw in a comparison key (the Uthmani small waw). */
export const OPTIONAL_WAW = '\u06E5';
/** Optional yeh in a comparison key (the Uthmani small yeh). */
export const OPTIONAL_YEH = '\u06E6';
/** Waw-or-alef in a comparison key (Uthmani waw seat + dagger alef, « ٱلصَّلَوٰةَ »). Private-use code point. */
export const WAW_OR_ALEF = '\uE000';

/** The spellings each marker may take. The FIRST one is the rasm (text_clean) spelling. */
const MARKER_CHOICES: Record<string, string[]> = {
  [OPTIONAL_ALEF]: ['', '\u0627'], // nothing or ا
  [OPTIONAL_WAW]: ['', '\u0648'], // nothing or و
  [OPTIONAL_YEH]: ['', '\u064A'], // nothing or ي
  [WAW_OR_ALEF]: ['\u0648', '\u0627'], // و or ا
};
const MARKER_RE = /[\u0670\u06E5\u06E6\uE000]/g;
const HAS_MARKER_RE = /[\u0670\u06E5\u06E6\uE000]/;

/** Harakat, Quranic marks and tatweel (identical to the Tilawi normalizer). */
const DIACRITICS_RE = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
/** Same set minus the optional-letter marks (used for reference keys only). */
const DIACRITICS_KEEP_OPTIONAL_RE = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06E4\u06E7-\u06ED\u0640]/g;

const FOLD: Record<string, string> = {
  '\u0623': '\u0627', // أ → ا
  '\u0625': '\u0627', // إ → ا
  '\u0622': '\u0627', // آ → ا
  '\u0671': '\u0627', // ٱ (wasla) → ا
  '\u0629': '\u0647', // ة → ه
  '\u0649': '\u064A', // ى → ي
  '\u0624': '\u0648', // ؤ → و   (addition to Tilawi)
  '\u0626': '\u064A', // ئ → ي   (addition to Tilawi)
  '\u0621': '', //            ء removed (addition to Tilawi)
};
const FOLD_RE = /[\u0621\u0622\u0623\u0624\u0625\u0626\u0629\u0649\u0671]/g;

/** Any non-space character repeated: "xx…" → "x". */
const REPEAT_RE = /([^\s])\1+/g;

function fold(text: string): string {
  return text.replace(FOLD_RE, (ch) => FOLD[ch]);
}

/** Step d: collapse runs of the same letter. */
export function collapseRepeats(text: string): string {
  return text.replace(REPEAT_RE, '$1');
}

function collapseSpaces(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(' ');
}

/** Normalize Arabic text for comparison (steps a to e above). Idempotent. */
export function normalizeArabic(text: string): string {
  let t = text.replace(/\uFEFF/g, '');
  t = t.replace(DIACRITICS_RE, '');
  t = fold(t);
  t = collapseRepeats(t);
  return collapseSpaces(t);
}

/** Normalize, then split on whitespace. */
export function tokenizeArabic(text: string): string[] {
  const n = normalizeArabic(text);
  return n ? n.split(' ') : [];
}

/** True when the string contains at least one Arabic base letter (not only marks). */
export function hasArabicLetter(token: string): boolean {
  return /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06D5\u06EE\u06EF\u06FA-\u06FC]/.test(token);
}

/**
 * Comparison key of ONE Uthmani word, keeping the optional letters (see top of file).
 * Example: « ٱلْعَٰلَمِينَ » → "الع" + U+0670 + "لمين", which matches « العلمين » and « العالمين ».
 * Only meant for raw Uthmani (or plain) words: do not apply it twice.
 */
export function uthmaniWordKey(word: string): string {
  let t = word.replace(/\uFEFF/g, '').replace(/\s+/g, '');
  t = t.replace(/\u0648\u0670/g, WAW_OR_ALEF); // وٰ : waw seat of an alef → "و or ا"
  t = t.replace(/\u0649\u0670/g, '\u0649'); //   ىٰ : alef maqsura keeps its spelling
  t = t.replace(/\u06E7/g, OPTIONAL_YEH); //       small high yeh = small yeh
  t = t.replace(DIACRITICS_KEEP_OPTIONAL_RE, '');
  t = fold(t);
  return collapseRepeats(t);
}

/** Maximum markers expanded per word (2^8 = 256 spellings); the real maximum in the Quran is 3. */
const MAX_MARKERS = 8;

/**
 * All spellings a key stands for (every combination of the marker choices), each passed
 * through `collapseRepeats`, without duplicates. A plain key (no marker) gives [key].
 */
export function expandKey(key: string): string[] {
  const marks = key.match(MARKER_RE) ?? [];
  if (marks.length === 0) return [collapseRepeats(key)];
  if (marks.length > MAX_MARKERS) return [keyDefault(key)];
  const parts = key.split(MARKER_RE);
  const out = new Set<string>();
  for (let mask = 0; mask < 1 << marks.length; mask++) {
    let s = parts[0];
    for (let k = 0; k < marks.length; k++) {
      s += MARKER_CHOICES[marks[k]][(mask >> k) & 1];
      s += parts[k + 1];
    }
    out.add(collapseRepeats(s));
  }
  return [...out];
}

/** The rasm spelling of a key: first choice of every marker (equals Tanzil text_clean, normalized). */
export function keyDefault(key: string): string {
  return collapseRepeats(key.replace(MARKER_RE, (m) => MARKER_CHOICES[m][0]));
}

/**
 * Strict word equality, used by the DP alignment and by WER: the normalized
 * recognized word must be EXACTLY one of the spellings the key stands for.
 */
export function keyMatches(key: string, normalizedWord: string): boolean {
  if (key === normalizedWord) return true;
  if (!HAS_MARKER_RE.test(key)) return false;
  return expandKey(key).includes(normalizedWord);
}
