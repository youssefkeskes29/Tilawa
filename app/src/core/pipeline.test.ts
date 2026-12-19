/**
 * Pipeline tests with a fake transcriber. The audio and alignment modules are
 * written by other workstreams; the tests are skipped while they are missing.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { AsrResult, AudioSignal, RecitationSession, Verse } from './contracts';

const ready = ['audio/index.ts', 'alignment/index.ts'].every((f) => existsSync(join(__dirname, f)));

const verse: Verse = {
  surah: 112,
  ayah: 1,
  text: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ',
  textClean: 'قل هو الله أحد',
};

function signal(seconds: number, sr = 44100, amp = 0.2): AudioSignal {
  const x = new Float32Array(Math.round(seconds * sr));
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * 220 * i) / sr);
  return { channels: [x], sampleRate: sr, encoding: 'float32 (test)', bitDepth: null, source: 'microphone' };
}

function fakeResult(text: string): AsrResult {
  return {
    text,
    tokenIds: [1, 2],
    timeSteps: 10,
    vocabSize: 1025,
    msPerFrame: 80,
    inferenceMs: 5,
    verseMatch: null,
    frameArgmax: [],
    pieces: {},
    blankId: 1024,
  };
}

describe.skipIf(!ready)('pipeline', () => {
  async function makeSession(): Promise<RecitationSession> {
    const { runPreprocess } = await import('./pipeline');
    const sig = signal(2);
    const { report, ms } = runPreprocess(sig);
    expect(report.asrSampleRate).toBe(16000);
    expect(report.asrInput.length).toBeGreaterThan(30000);
    expect(ms).toBeGreaterThanOrEqual(0);
    return {
      id: 't',
      surah: 112,
      ayah: 1,
      createdAt: 0,
      signal: sig,
      preprocess: report,
      timings: { preprocessMs: ms, asrMs: null, alignMs: null, totalMs: null },
      asr: null,
      asrError: null,
      alignment: null,
    };
  }

  it('fills asr, alignment and timings on success', async () => {
    const { runRecognition } = await import('./pipeline');
    const s = await makeSession();
    let got: Float32Array | null = null;
    const out = await runRecognition(s, { transcribe: async (a) => ((got = a), fakeResult('قل هو الله احد')) }, verse);
    expect(got).toBe(s.preprocess.asrInput);
    expect(out.asrError).toBeNull();
    expect(out.asr?.text).toBe('قل هو الله احد');
    expect(out.alignment).not.toBeNull();
    expect(out.alignment!.expectedCount).toBe(4);
    expect(out.alignment!.counts.match).toBe(4);
    expect(out.timings.asrMs).not.toBeNull();
    expect(out.timings.alignMs).not.toBeNull();
    expect(out.timings.totalMs).toBeGreaterThanOrEqual(out.timings.preprocessMs);
    expect(s.asr).toBeNull(); // input session is not mutated
  });

  it('puts transcribe errors in asrError and never throws', async () => {
    const { runRecognition } = await import('./pipeline');
    const s = await makeSession();
    const out = await runRecognition(
      s,
      {
        transcribe: async () => {
          throw new Error('asr_no_speech');
        },
      },
      verse,
    );
    expect(out.asrError).toBe('asr_no_speech');
    expect(out.asr).toBeNull();
    expect(out.alignment).toBeNull();
    expect(out.timings.totalMs).toBeNull();
  });

  it('reports an empty ASR input', async () => {
    const { runRecognition } = await import('./pipeline');
    const s = await makeSession();
    const out = await runRecognition({ ...s, preprocess: { ...s.preprocess, asrInput: new Float32Array(0) } }, { transcribe: async () => fakeResult('') }, verse);
    expect(out.asrError).toBe('asr_empty_input');
  });
});

describe('splitAtPauses', () => {
  it('keeps a short clip whole', async () => {
    const { splitAtPauses } = await import('./pipeline');
    expect(splitAtPauses(new Float32Array(16000 * 20))).toEqual([[0, 16000 * 20]]);
  });

  it('cuts a long clip inside its pauses, with every piece under the limit', async () => {
    const { splitAtPauses } = await import('./pipeline');
    const sr = 16000;
    const x = new Float32Array(sr * 60);
    for (let i = 0; i < x.length; i++) x[i] = 0.3 * Math.sin(i / 5);
    for (const t of [18, 40]) x.fill(0, t * sr, (t + 1) * sr); // 1 s pauses at 18 s and 40 s
    const ranges = splitAtPauses(x, sr);
    expect(ranges[0][0]).toBe(0);
    expect(ranges[ranges.length - 1][1]).toBe(x.length);
    for (const [a, b] of ranges) expect(b - a).toBeLessThanOrEqual(25 * sr);
    for (const [, b] of ranges.slice(0, -1)) expect(x[b]).toBe(0);
  });
});
