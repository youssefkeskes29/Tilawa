/** RMS of a chunk in dBFS, clamped to [-90, 0] (-90 for digital silence). */
export function chunkDbfs(x: Float32Array): number {
  if (x.length === 0) return -90;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  const rms = Math.sqrt(sum / x.length);
  return rms > 0 ? Math.max(-90, Math.min(0, 20 * Math.log10(rms))) : -90;
}

export function concatFloat32(chunks: Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}
