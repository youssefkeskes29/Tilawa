/**
 * Edit distance (Levenshtein) by dynamic programming.
 *
 * Let a = a1..an (reference) and b = b1..bm (hypothesis). D[i][j] is the minimum
 * number of edits that turn the prefix a1..ai into the prefix b1..bj.
 *
 *   Base cases:  D[0][j] = j   (insert the j first symbols of b)
 *                D[i][0] = i   (delete the i first symbols of a)
 *
 *   Recurrence:  D[i][j] = min( D[i-1][j]   + 1,      deletion of ai
 *                               D[i][j-1]   + 1,      insertion of bj
 *                               D[i-1][j-1] + cost )  match (cost 0) or substitution (cost 1)
 *                with cost = 0 if ai equals bj, else 1.
 *
 * Why it is correct: the last step of any optimal edit script that aligns a1..ai with
 * b1..bj is one of these three moves, and what remains before it is an optimal script
 * for a smaller pair of prefixes (optimal substructure). Filling the table row by row
 * reuses those sub-results, so the cost is O(n·m) time instead of exponential.
 * D[n][m] is the distance. The same table, read backwards, gives the alignment
 * itself (see `alignWords` in align.ts).
 */

/** Equality used by default: strict JavaScript identity. */
const defaultEq = <T,>(x: T, y: T): boolean => Object.is(x, y);

/**
 * Levenshtein distance between two sequences (characters, words, tokens…).
 * Uses two rows only (O(m) memory) because only the number is needed.
 */
export function levenshtein<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean = defaultEq): number {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  let prev = new Array<number>(m + 1);
  let curr = new Array<number>(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j; // D[0][j] = j
  for (let i = 1; i <= n; i++) {
    curr[0] = i; // D[i][0] = i
    for (let j = 1; j <= m; j++) {
      const cost = eq(a[i - 1], b[j - 1]) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const t = prev;
    prev = curr;
    curr = t;
  }
  return prev[m];
}

/**
 * The full (n+1) x (m+1) DP table D, for a given word equality.
 * Row i = reference prefix of length i, column j = hypothesis prefix of length j.
 */
export function dpTable<T>(a: T[], b: T[], eq: (x: T, y: T) => boolean = defaultEq): number[][] {
  const n = a.length;
  const m = b.length;
  const D: number[][] = [];
  for (let i = 0; i <= n; i++) {
    D.push(new Array<number>(m + 1).fill(0));
    D[i][0] = i;
  }
  for (let j = 0; j <= m; j++) D[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = eq(a[i - 1], b[j - 1]) ? 0 : 1;
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + cost);
    }
  }
  return D;
}
