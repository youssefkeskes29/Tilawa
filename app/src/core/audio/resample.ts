/**
 * Sample-rate conversion by windowed-sinc interpolation (band-limited).
 *
 * Ideal reconstruction (Shannon): a signal band-limited to fs/2 is
 *     x(t) = Σ_n x[n] · sinc(fs·t − n),   sinc(u) = sin(πu)/(πu).
 * To resample we evaluate x(t) at the new instants t_m = m / f_out.
 *
 * Anti-aliasing: when we DOWN-sample (48 kHz → 16 kHz), everything above the
 * new Nyquist frequency f_out/2 = 8 kHz would fold back (alias) into the band.
 * So the interpolation kernel is a low-pass filter with cutoff
 *     fc = min(f_in, f_out) / 2
 * and, in input-sample units (normalized cutoff ν = fc / f_in),
 *     h(τ) = 2ν · sinc(2ν·τ) · w(τ / T)
 * where w is a Kaiser window truncating the kernel to |τ| ≤ T, T = Z / (2ν)
 * (Z = zero crossings of the sinc on each side).
 *
 * Efficiency (polyphase): when f_out / f_in = L / M (reduced fraction), output
 * sample m sits at input position m·M/L, whose fractional part takes only L
 * distinct values. The L sets of filter taps are computed once, then each
 * output sample is a plain dot product. 48000 → 16000: L = 1, M = 3;
 * 44100 → 16000: L = 160, M = 441.
 */

/** Zero crossings of the sinc kept on each side of the centre (32 in total). */
const ZERO_CROSSINGS = 16;
/** Kaiser β: ≈ 80 dB stop-band attenuation. */
const KAISER_BETA = 8;
/** Above this many phases we compute the taps on the fly instead of caching them. */
const MAX_CACHED_PHASES = 2048;

/** Modified Bessel function of the first kind, order 0 (power series), used by the Kaiser window. */
function besselI0(x: number): number {
  let sum = 1;
  let term = 1;
  const half = x / 2;
  for (let k = 1; k < 50; k++) {
    term *= (half / k) * (half / k);
    sum += term;
    if (term < 1e-12 * sum) break;
  }
  return sum;
}

function gcd(a: number, b: number): number {
  while (b !== 0) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

/**
 * Filter taps for one output sample located at fractional input position
 * `frac` (0 ≤ frac < 1) after an integer sample `base`. Tap j multiplies
 * x[base + first + j], i.e. it sits at offset τ = (first + j) − frac from the
 * exact output instant, and weighs h(τ) = 2ν·sinc(2ν·τ)·kaiser(τ/T).
 * Taps are normalized to sum 1 (unit gain at 0 Hz).
 */
function computeTaps(frac: number, first: number, numTaps: number, nu: number, halfWidth: number, i0Beta: number): Float64Array {
  const taps = new Float64Array(numTaps);
  let sum = 0;
  for (let j = 0; j < numTaps; j++) {
    const tau = first + j - frac;
    const u = tau / halfWidth;
    if (Math.abs(u) >= 1) continue;
    const arg = 2 * nu * tau;
    const sinc = arg === 0 ? 1 : Math.sin(Math.PI * arg) / (Math.PI * arg);
    const kaiser = besselI0(KAISER_BETA * Math.sqrt(1 - u * u)) / i0Beta;
    taps[j] = 2 * nu * sinc * kaiser;
    sum += taps[j];
  }
  if (sum !== 0) for (let j = 0; j < numTaps; j++) taps[j] /= sum;
  return taps;
}

/**
 * Resample x from `fromRate` to `toRate` Hz with an anti-aliasing windowed-sinc
 * low-pass (cutoff min(from, to)/2, Kaiser window, 16 zero crossings per side).
 * Output length = round(N · toRate / fromRate). Identity (copy) when rates are equal.
 */
export function resample(x: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (!(fromRate > 0) || !(toRate > 0)) throw new Error(`resample: invalid rates ${fromRate} → ${toRate}`);
  if (fromRate === toRate) return new Float32Array(x);
  const outLength = Math.round((x.length * toRate) / fromRate);
  const out = new Float32Array(outLength);
  if (x.length === 0) return out;

  const nu = Math.min(fromRate, toRate) / 2 / fromRate; // cutoff in cycles per input sample
  const halfWidth = ZERO_CROSSINGS / (2 * nu); // kernel half-length in input samples
  const numTaps = 2 * Math.ceil(halfWidth) + 1;
  const reach = Math.ceil(halfWidth); // taps cover x[base − reach … base + reach]
  const i0Beta = besselI0(KAISER_BETA);

  // Ratio as a reduced fraction L/M (integer rates; otherwise fall back to on-the-fly taps).
  const integerRates = Number.isInteger(fromRate) && Number.isInteger(toRate);
  const g = integerRates ? gcd(fromRate, toRate) : 1;
  const L = integerRates ? toRate / g : 0; // number of distinct phases
  const M = integerRates ? fromRate / g : 0;
  const usePolyphase = integerRates && L <= MAX_CACHED_PHASES;

  // phaseTaps[p] = taps for an output sample at input position base + p/L.
  const phaseTaps: Float64Array[] = [];
  if (usePolyphase) {
    for (let p = 0; p < L; p++) phaseTaps.push(computeTaps(p / L, -reach, numTaps, nu, halfWidth, i0Beta));
  }

  for (let m = 0; m < outLength; m++) {
    let base: number;
    let taps: Float64Array;
    if (usePolyphase) {
      // Exact integer arithmetic: input position = m·M/L = base + p/L.
      const num = m * M;
      base = Math.floor(num / L);
      taps = phaseTaps[num - base * L];
    } else {
      const t = (m * fromRate) / toRate;
      base = Math.floor(t);
      taps = computeTaps(t - base, -reach, numTaps, nu, halfWidth, i0Beta);
    }
    const first = base - reach;
    let acc = 0;
    // Samples outside [0, N) are treated as zero.
    const jStart = Math.max(0, -first);
    const jEnd = Math.min(numTaps, x.length - first);
    for (let j = jStart; j < jEnd; j++) acc += taps[j] * x[first + j];
    out[m] = acc;
  }
  return out;
}
