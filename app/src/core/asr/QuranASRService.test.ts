import { describe, expect, it } from 'vitest';

import type { AsrRunner } from '../contracts';
import { QuranASRService } from './QuranASRService';
import { hasTextAssets, readTextAssets } from './testAssets';

const BLANK = 1024;
const VOCAB = 1025;

/** A fake model: one-hot log-probs (0 for the chosen id, -20 elsewhere) for a fixed frame sequence. */
function oneHotRunner(frameIds: number[]): AsrRunner & { calls: number } {
  const r = {
    calls: 0,
    async run() {
      r.calls++;
      const lp = new Float32Array(frameIds.length * VOCAB).fill(-20);
      frameIds.forEach((id, t) => (lp[t * VOCAB + id] = 0));
      return { logprobs: lp, timeSteps: frameIds.length, vocabSize: VOCAB };
    },
  };
  return r;
}

/** CTC frames for a token sequence: each token twice, then a blank (repeats collapse, blanks drop). */
function framesFor(tokens: number[]): number[] {
  const f: number[] = [BLANK];
  for (const t of tokens) f.push(t, t, BLANK);
  return f;
}

function tone(seconds: number, amp = 0.1, sr = 16000): Float32Array {
  const x = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * 220 * i) / sr);
  return x;
}

describe.skipIf(!hasTextAssets)('QuranASRService (fake one-hot runner, real text assets)', () => {
  const assets = () => readTextAssets();
  // 2:255 (Ayat al-Kursi): long and distinctive.
  const tokens = () => assets().quranCtcTokens['2:255:255'];

  function makeService(frames: number[], opts: { failRunner?: number } = {}) {
    const runner = oneHotRunner(frames);
    let runnerCreates = 0;
    let assetLoads = 0;
    const svc = new QuranASRService({
      loadAssets: async () => {
        assetLoads++;
        return assets();
      },
      createRunner: async () => {
        runnerCreates++;
        if (opts.failRunner && runnerCreates <= opts.failRunner) throw new Error('asr_engine_unavailable');
        return { runner, provider: 'fake (test)', fileName: 'fake.onnx' };
      },
    });
    return { svc, runner, counts: () => ({ runnerCreates, assetLoads }) };
  }

  it('goes idle -> loading -> ready and reports model info', async () => {
    const { svc } = makeService(framesFor(tokens()));
    const seen: string[] = [];
    svc.subscribe((s) => seen.push(s.status));
    expect(svc.state.status).toBe('idle');
    const p = svc.load();
    expect(svc.state.status).toBe('loading');
    const info = await p;
    expect(svc.state).toEqual({ status: 'ready', info });
    expect(seen).toEqual(['loading', 'ready']);
    expect(info.vocabSize).toBe(1025);
    expect(info.blankId).toBe(1024);
    expect(info.provider).toBe('fake (test)');
    expect(info.loadMs).toBeGreaterThanOrEqual(0);
    expect(svc.lastLoadBreakdown!.totalMs).toBeGreaterThanOrEqual(0);
  });

  it('shares one load between concurrent callers', async () => {
    const { svc, counts } = makeService(framesFor(tokens()));
    const [a, b] = await Promise.all([svc.load(), svc.load()]);
    expect(a).toBe(b);
    expect(counts()).toEqual({ runnerCreates: 1, assetLoads: 1 });
    await svc.load();
    expect(counts().runnerCreates).toBe(1);
  });

  it('becomes unavailable when the runner fails, and a later load retries', async () => {
    const { svc } = makeService(framesFor(tokens()), { failRunner: 1 });
    await expect(svc.load()).rejects.toThrow('asr_engine_unavailable');
    expect(svc.state).toEqual({ status: 'unavailable', reason: 'asr_engine_unavailable' });
    await expect(svc.load()).resolves.toBeTruthy();
    expect(svc.state.status).toBe('ready');
  });

  it('decodes the frames, builds frameArgmax/pieces and matches the verse', async () => {
    const frames = framesFor(tokens());
    const { svc } = makeService(frames);
    const audio = tone(8);
    const r = await svc.transcribe(audio); // loads lazily
    expect(r.timeSteps).toBe(frames.length);
    expect(r.vocabSize).toBe(VOCAB);
    expect(r.blankId).toBe(BLANK);
    expect(r.tokenIds).toEqual(tokens());
    expect(r.frameArgmax.map((f) => f.id)).toEqual(frames);
    expect(r.frameArgmax.every((f) => f.logprob === 0)).toBe(true);
    expect(r.msPerFrame).toBeCloseTo(8000 / frames.length, 6);
    expect(r.inferenceMs).toBeGreaterThanOrEqual(0);
    expect(r.pieces[BLANK]).toBe('<blank>');
    for (const id of tokens()) expect(typeof r.pieces[id]).toBe('string');
    expect(Object.keys(r.pieces).length).toBe(new Set([...frames, ...tokens()]).size);
    expect(r.text.length).toBeGreaterThan(50);
    expect(r.verseMatch).not.toBeNull();
    expect(r.verseMatch!.surah).toBe(2);
    expect(r.verseMatch!.ayah).toBe(255);
    expect(r.verseMatch!.trusted).toBe(true);
    expect(r.verseMatch!.score).toBeGreaterThan(0.8);
  });

  it('reports an untrusted best guess for a near-empty transcript', async () => {
    const { svc } = makeService(framesFor(tokens().slice(0, 1)));
    const r = await svc.transcribe(tone(2));
    if (r.verseMatch) expect(r.verseMatch.trusted).toBe(false);
  });

  it('throws asr_no_speech on silence without running the model', async () => {
    const { svc, runner } = makeService(framesFor(tokens()));
    await expect(svc.transcribe(new Float32Array(16000 * 3))).rejects.toThrow('asr_no_speech');
    await expect(svc.transcribe(tone(3, 0.0005))).rejects.toThrow('asr_no_speech');
    expect(runner.calls).toBe(0);
    expect(svc.state.status).toBe('idle');
  });
});
