import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { RawQuranVerse } from '../contracts';
import { keyDefault } from '../alignment/normalize';
import { buildQuranIndex, splitVerseWords, splitVerseWordsDetailed } from './index';

const QURAN_PATH = join(dirname(fileURLToPath(import.meta.url)), '../../../assets/model/quran.json');
const raw: RawQuranVerse[] = JSON.parse(readFileSync(QURAN_PATH, 'utf8'));
const index = buildQuranIndex(raw);

describe('buildQuranIndex', () => {
  it('has 114 surahs and 6236 verses', () => {
    expect(index.surahs).toHaveLength(114);
    expect(index.surahs.map((s) => s.number)).toEqual(Array.from({ length: 114 }, (_, i) => i + 1));
    expect(index.surahs.reduce((t, s) => t + s.ayahCount, 0)).toBe(6236);
  });

  it('has Al-Fatiha 1:1 to 1:7 and Al-Baqara with 286 ayat', () => {
    for (let a = 1; a <= 7; a++) expect(index.getVerse(1, a)?.ayah).toBe(a);
    expect(index.getVerse(1, 8)).toBeUndefined();
    expect(index.getAyahs(1)).toHaveLength(7);
    expect(index.getSurah(2)?.ayahCount).toBe(286);
    expect(index.getSurah(2)?.nameEn).toBe('Al-Baqara');
    expect(index.getAyahs(2)).toHaveLength(286);
    expect(index.getSurah(115)).toBeUndefined();
  });

  it('removes only the BOM: the text is otherwise verbatim', () => {
    const v = index.getVerse(1, 1)!;
    expect(v.text.includes('\uFEFF')).toBe(false);
    expect(v.textClean.includes('\uFEFF')).toBe(false);
    expect(v.text).toBe(raw[0].text_uthmani.replace('\uFEFF', ''));
    for (const r of raw) {
      const verse = index.getVerse(r.surah, r.ayah)!;
      expect(verse.text).toBe(r.text_uthmani.replace(/\uFEFF/g, ''));
    }
    expect(index.getSurah(1)?.nameAr).toBe(raw[0].surah_name.replace(/\uFEFF/g, ''));
  });
});

describe('splitVerseWords over the whole Quran', () => {
  it('gives display and compare arrays of equal length for all 6236 verses', () => {
    const sources: Record<string, number> = {};
    let words = 0;
    let overriddenWords = 0;
    for (const s of index.surahs) {
      for (const v of index.getAyahs(s.number)) {
        const d = splitVerseWordsDetailed(v);
        expect(d.display.length).toBe(d.compare.length);
        expect(d.display.length).toBeGreaterThan(0);
        for (const k of d.compare) expect(k.length).toBeGreaterThan(0);
        // Every displayed word is a verbatim token of the Uthmani text.
        for (const w of d.display) expect(v.text.split(/\s+/)).toContain(w);
        sources[d.source] = (sources[d.source] ?? 0) + 1;
        words += d.display.length;
        overriddenWords += d.cleanOverrides.length;
      }
    }
    // Reported numbers (see the workstream report).
    console.log('[splitVerseWords] verses by key source:', sources, 'words:', words, 'clean overrides:', overriddenWords);
    expect(Object.values(sources).reduce((a, b) => a + b, 0)).toBe(6236);
    expect(sources['uthmani-fallback'] ?? 0).toBe(0);
    expect(overriddenWords).toBe(0);
  });

  it('the rasm spelling of every key equals the normalized text_clean word', async () => {
    const { normalizeArabic, hasArabicLetter } = await import('../alignment/normalize');
    for (const s of index.surahs) {
      for (const v of index.getAyahs(s.number)) {
        const { compare } = splitVerseWords(v);
        const clean = v.textClean.split(/\s+/).filter(hasArabicLetter).map(normalizeArabic);
        expect(compare.map(keyDefault)).toEqual(clean);
      }
    }
  });

  it('drops standalone marks (۞, pause marks) from the displayed words', () => {
    const v = index.getVerse(11, 24)!; // starts with ۞ and contains ۚ
    const { display } = splitVerseWords(v);
    expect(v.text.startsWith('۞')).toBe(true);
    expect(display).not.toContain('۞');
    expect(display).not.toContain('ۚ');
    expect(display[0]).toBe('مَثَلُ');
  });

  it('keeps dagger alef as an optional alef in the key', () => {
    const { display, compare } = splitVerseWords(index.getVerse(1, 2)!);
    expect(display).toHaveLength(4);
    expect(compare[3]).toBe('الع\u0670لمين');
  });
});
