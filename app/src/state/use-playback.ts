import { useCallback, useEffect, useRef, useState } from 'react';

import { playMono } from '@/src/platform/player';

/** Plays a mono buffer through the platform player; tracks an approximate playhead (s). */
export function usePlayback() {
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const handle = useRef<{ stop(): void } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    try {
      handle.current?.stop();
    } catch {
      /* ignore */
    }
    handle.current = null;
    setPlaying(false);
    setPlayhead(null);
  }, []);

  useEffect(() => stop, [stop]);

  /** offsetS: time of samples[0] in the original signal, for the playhead. */
  const play = useCallback(
    async (samples: Float32Array, sampleRate: number, offsetS = 0) => {
      stop();
      setError(null);
      if (samples.length === 0) return;
      try {
        handle.current = await playMono(samples, sampleRate);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      const dur = samples.length / sampleRate;
      const t0 = Date.now();
      setPlaying(true);
      setPlayhead(offsetS);
      timer.current = setInterval(() => {
        const t = (Date.now() - t0) / 1000;
        if (t >= dur) stop();
        else setPlayhead(offsetS + t);
      }, 50);
    },
    [stop],
  );

  return { playing, playhead, error, play, stop };
}
