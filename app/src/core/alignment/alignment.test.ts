import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { RawQuranVerse } from '../contracts';
import { buildQuranIndex, splitVerseWords } from '../quran';
import {
  alignRange,
  alignVerse,
  alignWords,
  charErrorRate,
  editDistanceMatrix,
  expandKey,
  isNearMatch,
  keyMatches,
  levenshtein,
  normalizeArabic,
  tokenizeArabic,
  uthmaniWordKey,
  wordErrorRate,
} from './index';

const QURAN_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../../assets/model/quran.json');
const index = buildQuranIndex(JSON.parse(readFileSync(QURAN_PATH, 'utf8')) as RawQuranVerse[]);
const verse = (s: number, a: number) => index.getVerse(s, a)!;

/** Align a recognized fragment against expected words [from, to) of a verse. */
function alignSlice(s: number, a: number, from: number, to: number, recognized: string) {
  const { display, compare } = splitVerseWords(verse(s, a));
  return alignWords(display.slice(from, to), compare.slice(from, to), recognized.split(' '));
}

describe('normalizeArabic', () => {
  it('strips harakat, Quranic marks, tatweel and the BOM', () => {
    expect(normalizeArabic('\uFEFFبِسْمِ ٱللَّهِ')).toBe('بسم اله');
    expect(normalizeArabic('كَفَرُوا۟')).toBe('كفروا');
    expect(normalizeArabic('ـــمـــ')).toBe('م');
  });
  it('folds alef forms, ta marbuta, alef maqsura and hamza seats', () => {
    expect(normalizeArabic('أ إ آ ٱ')).toBe('ا ا ا ا');
    expect(normalizeArabic('رحمة')).toBe('رحمه');
    expect(normalizeArabic('على')).toBe('علي');
    expect(normalizeArabic('يؤمنون')).toBe('يومنون');
    expect(normalizeArabic('أبنائهم')).toBe('ابنايهم');
    expect(normalizeArabic('شيء')).toBe('شي');
  });
  it('collapses repeated letters (CTC doubling) and whitespace', () => {
    expect(normalizeArabic('والسسميع')).toBe('والسميع');
    expect(normalizeArabic('بالحييااه')).toBe('بالحياه');
    expect(normalizeArabic('  لاا   علي ')).toBe('لا علي');
  });
  it('is idempotent', () => {
    const v = verse(2, 255).text;
    expect(normalizeArabic(normalizeArabic(v))).toBe(normalizeArabic(v));
  });
  it('tokenizeArabic splits normalized text', () => {
    expect(tokenizeArabic('ٱلْحَمْدُ  لِلَّهِ')).toEqual(['الحمد', 'له']);
    expect(tokenizeArabic('   ')).toEqual([]);
  });
});

describe('Uthmani word keys', () => {
  it('dagger alef is optional: matches the rasm and the modern spelling', () => {
    expect(expandKey(uthmaniWordKey('ٱلْعَٰلَمِينَ')).sort()).toEqual(['العالمين', 'العلمين']);
    expect(keyMatches(uthmaniWordKey('ٱلرَّحْمَٰنِ'), 'الرحمن')).toBe(true);
    expect(keyMatches(uthmaniWordKey('ٱلرَّحْمَٰنِ'), 'الرحمان')).toBe(true);
  });
  it('waw seat + dagger alef matches « الصلوه » and « الصلاه »', () => {
    const k = uthmaniWordKey('ٱلصَّلَوٰةَ');
    expect(keyMatches(k, 'الصلاه')).toBe(true);
    expect(keyMatches(k, 'الصلوه')).toBe(true);
    expect(keyMatches(k, 'الصله')).toBe(false);
  });
  it('small waw / small yeh are optional', () => {
    expect(keyMatches(uthmaniWordKey('بِهِۦ'), 'به')).toBe(true);
    expect(keyMatches(uthmaniWordKey('بِهِۦ'), 'بهي')).toBe(true); // small yeh
    expect(keyMatches(uthmaniWordKey('لَهُۥ'), 'له')).toBe(true); // small waw
    expect(keyMatches(uthmaniWordKey('لَهُۥ'), 'لهو')).toBe(true);
    expect(keyMatches(uthmaniWordKey('إِبْرَٰهِـۧمَ'), 'ابراهيم')).toBe(true);
    expect(keyMatches(uthmaniWordKey('إِبْرَٰهِـۧمَ'), 'ابرهم')).toBe(true);
  });
});

describe('levenshtein / WER / CER', () => {
  it('classic character example: kitten → sitting = 3', () => {
    expect(levenshtein([...'kitten'], [...'sitting'])).toBe(3);
    expect(levenshtein([], [1, 2])).toBe(2);
    expect(levenshtein([1, 2], [])).toBe(2);
  });
  it('custom equality', () => {
    expect(levenshtein(['A', 'b'], ['a', 'B'], (x, y) => x.toLowerCase() === y.toLowerCase())).toBe(0);
  });
  it('wordErrorRate = (S + D + I) / N', () => {
    expect(wordErrorRate(['بسم', 'الله', 'الرحمن', 'الرحيم'], ['بسم', 'الله', 'الرحيم'])).toBe(0.25);
    expect(wordErrorRate(['بسم'], [])).toBe(1);
    expect(wordErrorRate([], [])).toBe(0);
  });
  it('charErrorRate on normalized text without spaces', () => {
    expect(charErrorRate('بِسْمِ ٱللَّهِ', 'بسم الله')).toBe(0);
    expect(charErrorRate('بسم', 'باسم')).toBeCloseTo(1 / 3);
    expect(charErrorRate('بسم الله', 'بسمالله')).toBe(0); // word split is not a character error
  });
});

describe('worked example (Lab): « بسم الله الرحمن الرحيم » vs « بسم الله الرحيم »', () => {
  const ref = 'بسم الله الرحمن الرحيم'.split(' ');
  const hyp = 'بسم الله الرحيم'.split(' ');
  it('gives the expected DP matrix', () => {
    expect(editDistanceMatrix(ref, hyp)).toEqual([
      [0, 1, 2, 3],
      [1, 0, 1, 2],
      [2, 1, 0, 1],
      [3, 2, 1, 1],
      [4, 3, 2, 1],
    ]);
  });
  it('backtrace gives match, match, delete, match', () => {
    const r = alignWords(ref, ref.map(uthmaniWordKey), hyp);
    expect(r.ops.map((o) => o.type)).toEqual(['match', 'match', 'delete', 'match']);
    expect(r.ops[2]).toMatchObject({ type: 'delete', expected: 'الرحمن', expectedIndex: 2 });
    expect(r.counts).toEqual({ match: 3, substitute: 0, delete: 1, insert: 0 });
    expect(r.wer).toBe(0.25);
    expect(r.wordStatus).toEqual(['matched', 'matched', 'missing', 'matched']);
  });
});

describe('alignVerse', () => {
  it('Al-Fatiha 1:1 and 1:2 with the strings the model outputs for a clean recitation', () => {
    for (const [a, text] of [
      [1, 'بسم الله الرحمن الرحيم'],
      [2, 'الحمد لله رب العالمين'],
    ] as const) {
      const r = alignVerse(verse(1, a), text);
      expect(r.wordStatus.every((s) => s === 'matched')).toBe(true);
      expect(r.counts).toEqual({ match: 4, substitute: 0, delete: 0, insert: 0 });
      expect(r.wer).toBe(0);
      expect(r.cer).toBe(0);
    }
  });

  it('exact transcription of every verse (text_clean and Uthmani) → all matched, WER 0', () => {
    for (const s of index.surahs) {
      for (const v of index.getAyahs(s.number)) {
        for (const text of [v.textClean, v.text]) {
          const r = alignVerse(v, text);
          if (r.wer !== 0) throw new Error(`${v.surah}:${v.ayah} WER ${r.wer}`);
          expect(r.cer).toBe(0);
        }
      }
    }
  });

  it('missing word → delete, status missing', () => {
    const r = alignVerse(verse(1, 2), 'الحمد لله العالمين');
    expect(r.counts).toEqual({ match: 3, substitute: 0, delete: 1, insert: 0 });
    expect(r.wordStatus).toEqual(['matched', 'matched', 'missing', 'matched']);
    expect(r.ops.find((o) => o.type === 'delete')).toMatchObject({ expected: splitVerseWords(verse(1, 2)).display[2], expectedIndex: 2 });
    expect(r.wer).toBe(0.25);
  });

  it('extra word → insert, expected words all matched', () => {
    const r = alignVerse(verse(1, 2), 'الحمد لله رب الكريم العالمين');
    expect(r.counts).toEqual({ match: 4, substitute: 0, delete: 0, insert: 1 });
    expect(r.ops.find((o) => o.type === 'insert')).toMatchObject({ recognized: 'الكريم', recognizedIndex: 3 });
    expect(r.wordStatus.every((s) => s === 'matched')).toBe(true);
    expect(r.wer).toBe(0.25);
  });

  it('substituted word → substitute, status substituted', () => {
    const r = alignVerse(verse(1, 1), 'بسم الله الرحمن الكريم');
    expect(r.counts).toEqual({ match: 3, substitute: 1, delete: 0, insert: 0 });
    expect(r.wordStatus[3]).toBe('substituted');
    expect(r.ops[3]).toMatchObject({ type: 'substitute', expected: splitVerseWords(verse(1, 1)).display[3], recognized: 'الكريم' });
    expect(r.wer).toBe(0.25);
    expect(r.cer).toBeGreaterThan(0);
  });

  it('repeated word → one insertion', () => {
    const r = alignVerse(verse(1, 2), 'الحمد لله لله رب العالمين');
    expect(r.counts).toEqual({ match: 4, substitute: 0, delete: 0, insert: 1 });
    expect(r.wordStatus.every((s) => s === 'matched')).toBe(true);
    expect(r.wer).toBe(0.25);
  });

  it('diacritics-only differences match', () => {
    const r = alignVerse(verse(1, 1), 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ');
    expect(r.wer).toBe(0);
    expect(r.wordStatus.every((s) => s === 'matched')).toBe(true);
  });

  it('orthographic differences (ى/ي, ة/ه, alef forms) match', () => {
    // 2:2 « ذَٰلِكَ ٱلْكِتَٰبُ لَا رَيْبَ ۛ فِيهِ ۛ هُدًۭى لِّلْمُتَّقِينَ »
    for (const text of ['ذلك الكتاب لا ريب فيه هدى للمتقين', 'ذلك الكتاب لا ريب فيه هدي للمتقين']) {
      expect(alignVerse(verse(2, 2), text).wer).toBe(0);
    }
    // 2:3 contains « ٱلصَّلَوٰةَ »: ة or ه, modern or rasm spelling
    const v = verse(2, 3);
    for (const w of ['الصلاة', 'الصلاه', 'الصلوة']) {
      const r = alignVerse(v, `الذين يؤمنون بالغيب ويقيمون ${w} ومما رزقناهم ينفقون`);
      expect(r.wer).toBe(0);
    }
    // alef forms: إلا / الا / ٱلا / آلا
    for (const w of ['إلا', 'الا', 'ٱلا', 'آلا']) {
      expect(alignSlice(23, 6, 0, 1, w).wer).toBe(0);
    }
  });

  it('real transcript 1 (23:6): « الا علي ازواجهم » → 0 errors', () => {
    const r = alignSlice(23, 6, 0, 3, 'الا علي ازواجهم');
    expect(r.wer).toBe(0);
    expect(r.wordStatus).toEqual(['matched', 'matched', 'matched']);
  });

  it('real transcript 2 (11:24): « كالااعمي », « والسسميع » (CTC doubling) → 0 errors', () => {
    // display after dropping ۞: [مَثَلُ, ٱلْفَرِيقَيْنِ, كَٱلْأَعْمَىٰ, وَٱلْأَصَمِّ, وَٱلْبَصِيرِ, وَٱلسَّمِيعِ, …]
    expect(normalizeArabic(splitVerseWords(verse(11, 24)).display[2])).toBe('كالاعمي');
    expect(alignSlice(11, 24, 2, 3, 'كالااعمي').wer).toBe(0);
    expect(alignSlice(11, 24, 5, 6, 'والسسميع').wer).toBe(0);
  });

  it('real transcript 3 (10:7): « لاا », « بالحييااه » match; « والين » for « والذين » is flagged', () => {
    const { display } = splitVerseWords(verse(10, 7));
    expect(normalizeArabic(display[6])).toBe('بالحيوه');
    expect(normalizeArabic(display[10])).toBe('والذين');
    expect(alignSlice(10, 7, 2, 3, 'لاا').wer).toBe(0);
    expect(alignSlice(10, 7, 6, 7, 'بالحييااه').wer).toBe(0);
    // The model really dropped the ذ: a consonant is missing, so it is a substitution
    // in WER AND in the colouring (the near-match rule requires the same consonants).
    const r = alignSlice(10, 7, 10, 11, 'والين');
    expect(r.counts.substitute).toBe(1);
    expect(r.wordStatus).toEqual(['substituted']);
  });

  it('alignVerse WER equals wordErrorRate on the same words', () => {
    const v = verse(10, 7);
    const text = 'ان الذين لاا يرجون لقاءنا ورضوا بالحييااه الدنيا واطمانوا بها والين هم عن اياتنا غافلون';
    const r = alignVerse(v, text);
    expect(r.wer).toBeCloseTo(wordErrorRate(splitVerseWords(v).display, text.split(' ')));
    expect(r.wer).toBeCloseTo(1 / 15);
    expect(r.wordStatus.filter((s) => s !== 'matched')).toEqual(['substituted']);
  });

  it('empty transcript → every word missing, WER 1', () => {
    const r = alignVerse(verse(1, 1), '');
    expect(r.wordStatus).toEqual(['missing', 'missing', 'missing', 'missing']);
    expect(r.wer).toBe(1);
    expect(r.cer).toBe(1);
  });
});

describe('near-match (colouring only)', () => {
  it('accepts long-vowel / seat differences in long words', () => {
    expect(isNearMatch('يسلون', 'يسالون')).toBe(true);
  });
  it('rejects consonant changes and short-word changes', () => {
    expect(isNearMatch('يعلمون', 'تعلمون')).toBe(false);
    expect(isNearMatch('والذين', 'والين')).toBe(false);
    expect(isNearMatch('قل', 'قال')).toBe(false);
  });
  it('a near-matched word is green but still one substitution in WER', () => {
    const r = alignWords(['يَسْـَٔلُونَكَ'], [uthmaniWordKey('يَسْـَٔلُونَكَ')], ['يسالونك']);
    expect(r.counts.substitute).toBe(1);
    expect(r.wer).toBe(1);
    expect(r.wordStatus).toEqual(['matched']);
  });
});

describe('optional basmala prefix (ayah 1 of surahs other than 1 and 9)', () => {
  it('2:1 recited without the basmala → 4 optional + 1 matched, WER 0', () => {
    const r = alignVerse(verse(2, 1), 'الم');
    expect(r.optionalPrefixWords).toBe(4);
    expect(r.wordStatus).toEqual(['optional', 'optional', 'optional', 'optional', 'matched']);
    expect(r.counts).toEqual({ match: 1, substitute: 0, delete: 0, insert: 0 });
    expect(r.ops).toHaveLength(1);
    expect(r.ops[0]).toMatchObject({ type: 'match', expectedIndex: 4 });
    expect(r.expectedCount).toBe(1);
    expect(r.wer).toBe(0);
    expect(r.cer).toBe(0);
  });

  it('2:1 recited with the basmala → 5 matched, prefix kept', () => {
    const r = alignVerse(verse(2, 1), 'بسم الله الرحمن الرحيم الم');
    expect(r.optionalPrefixWords).toBe(0);
    expect(r.wordStatus).toEqual(['matched', 'matched', 'matched', 'matched', 'matched']);
    expect(r.wer).toBe(0);
  });

  it('fewer edits wins; a tie keeps the prefix', () => {
    // « بسم الم »: with prefix 3 deletions; without prefix 1 insertion → prefix dropped.
    const r = alignVerse(verse(2, 1), 'بسم الم');
    expect(r.optionalPrefixWords).toBe(4);
    expect(r.counts.insert).toBe(1);
    // « بسم الله الم »: with prefix 2 deletions; without prefix 2 insertions → tie → prefix kept.
    const t = alignVerse(verse(2, 1), 'بسم الله الم');
    expect(t.optionalPrefixWords).toBe(0);
    expect(t.counts.delete).toBe(2);
  });

  it('1:1 is never optional', () => {
    const r = alignVerse(verse(1, 1), '');
    expect(r.optionalPrefixWords).toBe(0);
    expect(r.wordStatus).toEqual(['missing', 'missing', 'missing', 'missing']);
  });

  it('9:1 is not affected (no basmala)', () => {
    const v = verse(9, 1);
    const r = alignVerse(v, v.textClean);
    expect(r.optionalPrefixWords).toBe(0);
    expect(r.wer).toBe(0);
    expect(r.wordStatus.includes('optional')).toBe(false);
  });
});

it('nearMatch is set on green substitutions only', () => {
  const r = alignWords(['يَسْـَٔلُونَكَ', 'x'], [uthmaniWordKey('يَسْـَٔلُونَكَ'), 'قل'], ['يسالونك', 'قال']);
  expect(r.ops[0]).toMatchObject({ type: 'substitute', nearMatch: true });
  expect(r.ops[1].type).toBe('substitute');
  expect(r.ops[1].nearMatch).toBeUndefined();
  expect(r.wordStatus).toEqual(['matched', 'substituted']);
});

describe('alignRange', () => {
  it('aligns several verses at once and splits the word status per verse', () => {
    const vs = [verse(112, 1), verse(112, 2), verse(112, 3)];
    const text = 'قل هو الله احد الله الصمد لم يلد ولم يولد';
    const { alignment, verseStarts } = alignRange(vs, text);
    expect(verseStarts).toEqual([0, 8, 10]); // 112:1 carries the basmala in Tanzil
    expect(alignment.counts.match).toBe(alignment.expectedCount);
    expect(alignment.wer).toBe(0);
  });

  it('marks the verse that was skipped as missing, and only that one', () => {
    const vs = [verse(112, 1), verse(112, 2), verse(112, 3)];
    const { alignment, verseStarts } = alignRange(vs, 'قل هو الله احد لم يلد ولم يولد');
    const v2 = alignment.wordStatus.slice(verseStarts[1], verseStarts[2]);
    expect(v2.every((st) => st === 'missing')).toBe(true);
    expect(alignment.wordStatus.slice(0, verseStarts[1]).every((st) => st === 'matched' || st === 'optional')).toBe(true);
  });

  it('keeps the optional basmala rule when the range starts at ayah 1', () => {
    const { alignment } = alignRange([verse(112, 1), verse(112, 2)], 'قل هو الله احد الله الصمد');
    expect(alignment.optionalPrefixWords).toBe(4);
    expect(alignment.wer).toBe(0);
  });
});
