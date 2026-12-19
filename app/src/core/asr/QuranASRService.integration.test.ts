/**
 * Integration test: the real Tilawi model through onnxruntime-node on a real
 * licensed clip. onnxruntime-node is NOT an app dependency: it is taken from
 * tools/spike/node_modules and the test is skipped when it (or ffmpeg, or the
 * clip, or the model) is missing.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { AsrRunner } from '../contracts';
import { QuranASRService } from './QuranASRService';
import { APP_ROOT, MODEL_PATH, hasTextAssets, readTextAssets } from './testAssets';

const ORT_NODE_DIR = join(APP_ROOT, '..', 'tools', 'spike', 'node_modules', 'onnxruntime-node');
const CLIP = join(APP_ROOT, '..', 'eval-data', 'tadabur', 'tadabur_078030_r106.wav');
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const ready = hasTextAssets && existsSync(MODEL_PATH) && existsSync(ORT_NODE_DIR) && existsSync(CLIP) && hasFfmpeg;

function decode16kMono(file: string): Float32Array {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], {
    maxBuffer: 1 << 30,
  });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
  const b = r.stdout as Buffer;
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
}

function makeService(): QuranASRService {
    const ort = createRequire(import.meta.url)(ORT_NODE_DIR);
    return new QuranASRService({
      loadAssets: async () => readTextAssets(),
      createRunner: async () => {
        const session = await ort.InferenceSession.create(MODEL_PATH, { graphOptimizationLevel: 'all' });
        const audioName = session.inputNames.find((n: string) => /audio|signal|input/i.test(n)) ?? session.inputNames[0];
        const lengthName = session.inputNames.find((n: string) => /len/i.test(n)) ?? session.inputNames[1];
        const outputName = session.outputNames[0];
        const runner: AsrRunner = {
          async run(audio) {
            const out = (
              await session.run({
                [audioName]: new ort.Tensor('float32', audio, [1, audio.length]),
                [lengthName]: new ort.Tensor('int64', BigInt64Array.from([BigInt(audio.length)]), [1]),
              })
            )[outputName];
            const d = out.dims;
            return { logprobs: out.data as Float32Array, timeSteps: Number(d[d.length - 2]), vocabSize: Number(d[d.length - 1]) };
          },
        };
        return { runner, provider: 'onnxruntime-node (CPU)', fileName: basename(MODEL_PATH) };
      },
    });
}

describe.skipIf(!ready)('QuranASRService + onnxruntime-node (real model)', () => {
  const svc = ready ? makeService() : (undefined as never);

  it('identifies 78:30 from tadabur_078030_r106.wav (ffmpeg-decoded 16 kHz mono)', async () => {
    const info = await svc.load();
    expect(info.sizeBytes).toBe(88307366);
    expect(info.vocabSize).toBe(1025);

    const audio = decode16kMono(CLIP);
    const r = await svc.transcribe(audio);
    console.log(
      `[asr-int] load ${info.loadMs} ms (${JSON.stringify(svc.lastLoadBreakdown)}), ` +
        `${(audio.length / 16000).toFixed(2)} s audio -> ${r.timeSteps} frames, ${r.msPerFrame.toFixed(2)} ms/frame, ` +
        `inference ${r.inferenceMs} ms, match ${JSON.stringify(r.verseMatch)}, text "${r.text}"`,
    );
    expect(r.vocabSize).toBe(1025);
    expect(r.blankId).toBe(1024);
    expect(r.frameArgmax).toHaveLength(r.timeSteps);
    expect(r.msPerFrame).toBeGreaterThan(75);
    expect(r.msPerFrame).toBeLessThan(85);
    expect(r.text.length).toBeGreaterThan(0);
    expect(r.verseMatch).toMatchObject({ surah: 78, ayah: 30, trusted: true });
  });

  it('full pipeline: decodeWav (48 kHz stereo) -> preprocessForAsr -> model -> alignVerse', async () => {
    const hasModules = ['../audio/index.ts', '../alignment/index.ts', '../quran/index.ts'].every((f) => existsSync(join(__dirname, f)));
    if (!hasModules) return;
    const { decodeWav } = await import('../audio');
    const { buildQuranIndex } = await import('../quran');
    const { runPreprocess, runRecognition } = await import('../pipeline');
    const signal = decodeWav(new Uint8Array(readFileSync(CLIP)));
    expect(signal.sampleRate).toBe(48000);
    expect(signal.channels).toHaveLength(2);
    const { report, ms } = runPreprocess(signal);
    expect(report.asrSampleRate).toBe(16000);
    const verse = buildQuranIndex(readTextAssets().quran as never).getVerse(78, 30)!;
    const session = await runRecognition(
      {
        id: 'int',
        surah: 78,
        ayah: 30,
        createdAt: Date.now(),
        signal,
        preprocess: report,
        timings: { preprocessMs: ms, asrMs: null, alignMs: null, totalMs: null },
        asr: null,
        asrError: null,
        alignment: null,
      },
      svc,
      verse,
    );
    console.log(
      `[pipeline-int] preprocess ${ms} ms, asr ${session.timings.asrMs} ms, align ${session.timings.alignMs} ms; ` +
        `text "${session.asr?.text}", match ${JSON.stringify(session.asr?.verseMatch)}, WER ${session.alignment?.wer}, counts ${JSON.stringify(session.alignment?.counts)}`,
    );
    expect(session.asrError).toBeNull();
    expect(session.asr?.verseMatch).toMatchObject({ surah: 78, ayah: 30, trusted: true });
    expect(session.alignment).not.toBeNull();
    expect(session.alignment!.expectedCount).toBeGreaterThan(0);
    expect(session.timings.totalMs).not.toBeNull();
  });
});
