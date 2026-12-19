/**
 * Fast Fourier Transform (FFT), written from scratch for teaching purposes.
 *
 * The Discrete Fourier Transform (DFT) of N samples x[n] is
 *
 *     X[k] = Σ_{n=0}^{N-1} x[n] · e^{-j2πkn/N},   k = 0 … N-1
 *
 * Computed directly it costs O(N²) complex multiplications. The radix-2
 * Cooley-Tukey algorithm splits the sum into even and odd samples:
 *
 *     X[k]       = E[k] + W_N^k · O[k]
 *     X[k + N/2] = E[k] − W_N^k · O[k],      W_N^k = e^{-j2πk/N} (twiddle factor)
 *
 * where E and O are the N/2-point DFTs of the even and odd samples. Applying
 * the split recursively gives log2(N) stages of N/2 "butterflies": O(N log N).
 */

/** Smallest power of two ≥ n (n ≥ 1). Used to choose an FFT size: nextPow2(400) = 512. */
export function nextPow2(n: number): number {
  if (!Number.isFinite(n) || n <= 1) return 1;
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function isPowerOfTwo(n: number): boolean {
  return n >= 1 && (n & (n - 1)) === 0;
}

/**
 * In-place iterative radix-2 FFT: on return, (re, im) hold X[k] = Σ x[n] e^{-j2πkn/N}.
 *
 * `re` and `im` are the real and imaginary parts of the input (im = 0 for a
 * real signal). Their length N must be a power of two.
 *
 * Steps:
 *  1. Bit-reversal permutation: the iterative algorithm needs the input in
 *     bit-reversed order (e.g. for N = 8, index 1 = 001b goes to 100b = 4).
 *  2. log2(N) stages. At stage s, blocks have size `size` = 2, 4, …, N; each
 *     block combines two half-size DFTs with butterflies using the twiddle
 *     factors W_size^k = e^{-j2πk/size}.
 */
export function fftInPlace(re: Float64Array | Float32Array, im: Float64Array | Float32Array): void {
  const n = re.length;
  if (im.length !== n) throw new Error('fft: re and im must have the same length');
  if (!isPowerOfTwo(n)) throw new Error(`fft: length must be a power of two (got ${n})`);
  if (n === 1) return;

  // 1. Bit-reversal permutation.
  // j walks through the bit-reversed indices: we "add 1" to j starting from its
  // most significant bit, propagating the carry towards the least significant bit.
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }

  // 2. Butterfly stages.
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    // Twiddle step: W_size = e^{-j2π/size}. We advance the twiddle W_size^k
    // by repeated multiplication, recomputing cos/sin once per stage only.
    const theta = (-2 * Math.PI) / size;
    const wStepRe = Math.cos(theta);
    const wStepIm = Math.sin(theta);

    for (let blockStart = 0; blockStart < n; blockStart += size) {
      let wRe = 1; // W^0 = 1
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const top = blockStart + k; // index of E[k]
        const bottom = top + half; // index of O[k]
        // t = W^k · O[k]  (complex multiplication)
        const tRe = wRe * re[bottom] - wIm * im[bottom];
        const tIm = wRe * im[bottom] + wIm * re[bottom];
        // Butterfly: X[k] = E[k] + t,  X[k + half] = E[k] − t
        re[bottom] = re[top] - tRe;
        im[bottom] = im[top] - tIm;
        re[top] = re[top] + tRe;
        im[top] = im[top] + tIm;
        // W^{k+1} = W^k · W_step
        const nextRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextRe;
      }
    }
  }
}
