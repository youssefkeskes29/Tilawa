export {
  normalizeArabic,
  tokenizeArabic,
  uthmaniWordKey,
  expandKey,
  keyDefault,
  keyMatches,
  collapseRepeats,
  hasArabicLetter,
  OPTIONAL_ALEF,
  OPTIONAL_WAW,
  OPTIONAL_YEH,
  WAW_OR_ALEF,
} from './normalize';
export { levenshtein, dpTable } from './levenshtein';
export {
  alignWords,
  alignVerse,
  alignRange,
  wordErrorRate,
  charErrorRate,
  editDistanceMatrix,
  charSimilarity,
  closestSpelling,
  isNearMatch,
  NEAR_MATCH_THRESHOLD,
} from './align';
