import type { WindowType } from '../contracts';

/**
 * Analysis window w[n], n = 0 … N-1.
 *
 * Cutting a frame out of a signal multiplies it by a rectangle, whose spectrum
 * has high side lobes (−13 dB): energy "leaks" into far-away bins. A tapered
 * window trades a wider main lobe for much lower side lobes.
 *
 *  - hann (periodic):        w[n] = 0.5 − 0.5 cos(2πn/N)     (side lobes −31 dB)
 *  - hamming (periodic):     w[n] = 0.54 − 0.46 cos(2πn/N)   (side lobes −43 dB)
 *  - rectangular:            w[n] = 1
 *
 * "Periodic" (divide by N, not N−1) is the form used for STFT analysis: with a
 * hop of N/2 (Hann) the shifted windows sum to a constant.
 */
export function makeWindow(type: WindowType, length: number): Float32Array {
  const n = Math.max(0, Math.floor(length));
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const c = Math.cos((2 * Math.PI * i) / n);
    if (type === 'hann') w[i] = 0.5 - 0.5 * c;
    else if (type === 'hamming') w[i] = 0.54 - 0.46 * c;
    else w[i] = 1;
  }
  return w;
}
