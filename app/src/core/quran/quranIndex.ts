/**
 * Index of the Quran text (Tanzil, verbatim).
 *
 * The text is never modified: the only change is removing the byte-order mark
 * (U+FEFF) that the first record of quran.json starts with, which is an encoding
 * artefact, not part of the text.
 */
import type { QuranIndex, RawQuranVerse, SurahInfo, Verse } from '../contracts';

/** Remove the BOM (U+FEFF) and nothing else. */
export function stripBom(s: string): string {
  return s.replace(/\uFEFF/g, '');
}

/** Build the 114-surah index from the raw records (any order). */
export function buildQuranIndex(raw: RawQuranVerse[]): QuranIndex {
  const bySurah = new Map<number, Verse[]>();
  const names = new Map<number, { nameAr: string; nameEn: string }>();
  for (const r of raw) {
    const verse: Verse = {
      surah: r.surah,
      ayah: r.ayah,
      text: stripBom(r.text_uthmani),
      textClean: stripBom(r.text_clean ?? ''),
    };
    let list = bySurah.get(r.surah);
    if (!list) {
      list = [];
      bySurah.set(r.surah, list);
      names.set(r.surah, { nameAr: stripBom(r.surah_name), nameEn: stripBom(r.surah_name_en) });
    }
    list.push(verse);
  }
  const surahs: SurahInfo[] = [];
  for (const n of [...bySurah.keys()].sort((a, b) => a - b)) {
    const list = bySurah.get(n)!;
    list.sort((a, b) => a.ayah - b.ayah);
    const nm = names.get(n)!;
    surahs.push({ number: n, nameAr: nm.nameAr, nameEn: nm.nameEn, ayahCount: list.length });
  }
  const surahByNumber = new Map(surahs.map((s) => [s.number, s]));

  return {
    surahs,
    getSurah: (n) => surahByNumber.get(n),
    getAyahs: (surah) => (bySurah.get(surah) ?? []).slice(),
    getVerse: (surah, ayah) => {
      const list = bySurah.get(surah);
      if (!list) return undefined;
      const v = list[ayah - 1];
      return v && v.ayah === ayah ? v : list.find((x) => x.ayah === ayah);
    },
  };
}
