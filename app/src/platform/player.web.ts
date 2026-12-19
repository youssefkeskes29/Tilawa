/** Web playback through an AudioBuffer (nothing is written anywhere). */
let current: { stop(): void } | null = null;

export async function playMono(samples: Float32Array, sampleRate: number): Promise<{ stop(): void }> {
  current?.stop();
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  if (ctx.state === 'suspended') await ctx.resume();
  // AudioBuffer accepts 8–96 kHz on all major browsers; the context resamples to its own rate.
  const buf = ctx.createBuffer(1, Math.max(1, samples.length), sampleRate);
  buf.copyToChannel(Float32Array.from(samples), 0);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    try {
      src.stop();
    } catch {
      /* not started or already stopped */
    }
    src.disconnect();
    ctx.close().catch(() => {});
    if (current === handle) current = null;
  };
  const handle = { stop };
  src.onended = stop;
  src.start();
  current = handle;
  return handle;
}
