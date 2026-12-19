// Spike: run the Tilawi model on real licensed clips with onnxruntime-node and
// onnxruntime-web (WASM), compare outputs and record timings. Results are printed
// as JSON and written to spike-results.json. Nothing here is estimated.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ortNode from 'onnxruntime-node';
import * as ortWeb from 'onnxruntime-web';
import { createAsrSession, judgeAttempt } from '@tilawi/quran-asr';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const assets = join(root, 'assets-cache');
const clipsDir = join(root, 'eval-data', 'tadabur');
const modelPath = join(assets, 'fastconformer_full_mixed.onnx');

function decodePcm(file) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr}`);
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
}

function makeRunner(ort, session) {
  const audioName = session.inputNames.find((n) => /audio|signal|input/i.test(n)) ?? session.inputNames[0];
  const lengthName = session.inputNames.find((n) => /len/i.test(n)) ?? session.inputNames[1];
  const outputName = session.outputNames[0];
  return {
    audioName, lengthName, outputName,
    async run(audio) {
      const out = (await session.run({
        [audioName]: new ort.Tensor('float32', audio, [1, audio.length]),
        [lengthName]: new ort.Tensor('int64', BigInt64Array.from([BigInt(audio.length)]), [1]),
      }))[outputName];
      const d = out.dims;
      return { logprobs: out.data, timeSteps: Number(d[d.length - 2]), vocabSize: Number(d[d.length - 1]) };
    },
  };
}

const now = () => performance.now();
const results = { date: new Date().toISOString(), node: process.version, cpu: (await import('node:os')).cpus()[0].model };

const vocab = JSON.parse(readFileSync(join(assets, 'vocab.json'), 'utf8'));
const quranCtcTokens = JSON.parse(readFileSync(join(assets, 'quran_ctc_tokens.json'), 'utf8'));
const quran = JSON.parse(readFileSync(join(assets, 'quran.json'), 'utf8'));

let t = now();
const nodeSession = await ortNode.InferenceSession.create(modelPath, { graphOptimizationLevel: 'all' });
results.nodeLoadMs = Math.round(now() - t);
results.inputs = nodeSession.inputNames;
results.outputs = nodeSession.outputNames;
const nodeRunner = makeRunner(ortNode, nodeSession);
const asr = createAsrSession(nodeRunner, { vocab, quranCtcTokens, quran, blankId: 1024 });

const manifest = JSON.parse(readFileSync(join(clipsDir, 'manifest.json'), 'utf8'));
results.clips = [];
for (const clip of manifest) {
  const pcm = decodePcm(join(clipsDir, clip.file));
  t = now();
  const raw = await asr.transcribeRaw(pcm);
  const inferMs = Math.round(now() - t);
  const verse = quran.find((v) => v.surah === clip.surah && v.ayah === clip.ayah);
  const expectedWords = verse.text_uthmani.split(/\s+/).filter(Boolean);
  const judged = judgeAttempt(expectedWords, raw.text.split(/\s+/).filter(Boolean));
  results.clips.push({
    file: clip.file,
    expected: `${clip.surah}:${clip.ayah}`,
    samples16k: pcm.length,
    seconds: +(pcm.length / 16000).toFixed(3),
    timeSteps: raw.acoustic.timeSteps,
    msPerFrame: +((pcm.length / 16000) * 1000 / raw.acoustic.timeSteps).toFixed(2),
    vocabSize: raw.acoustic.vocabSize,
    inferMs,
    transcript: raw.text,
    reference: clip.text_ar_simple,
    matched: raw.championMatch ? `${raw.championMatch.surah}:${raw.championMatch.ayah}${raw.championMatch.ayah_end ? '-' + raw.championMatch.ayah_end : ''}` : 'no match',
    score: raw.championMatch ? +raw.championMatch.score.toFixed(3) : null,
    judge: { correct: judged.correct, errors: judged.apparentErrors, uncertain: judged.uncertain, insertions: judged.insertions, attempted: judged.attempted, expected: expectedWords.length },
    overallPercent: judged.overallPercent ?? null,
  });
  console.log(JSON.stringify(results.clips.at(-1)));
}

// onnxruntime-web (WASM backend) in Node, same clip, compare log-probabilities.
try {
  ortWeb.env.wasm.numThreads = 1;
  t = now();
  const webSession = await ortWeb.InferenceSession.create(readFileSync(modelPath), { executionProviders: ['wasm'] });
  results.webLoadMs = Math.round(now() - t);
  const webRunner = makeRunner(ortWeb, webSession);
  const pcm = decodePcm(join(clipsDir, manifest[0].file));
  const a = await nodeRunner.run(pcm);
  t = now();
  const b = await webRunner.run(pcm);
  results.webInferMs = Math.round(now() - t);
  let maxDiff = 0, argmaxAgree = 0;
  for (let f = 0; f < a.timeSteps; f++) {
    let ia = 0, ib = 0;
    for (let v = 0; v < a.vocabSize; v++) {
      const i = f * a.vocabSize + v;
      maxDiff = Math.max(maxDiff, Math.abs(a.logprobs[i] - b.logprobs[i]));
      if (a.logprobs[i] > a.logprobs[f * a.vocabSize + ia]) ia = v;
      if (b.logprobs[i] > b.logprobs[f * b.vocabSize + ib]) ib = v;
    }
    if (ia === ib) argmaxAgree++;
  }
  results.web = { ok: true, sameShape: a.timeSteps === b.timeSteps && a.vocabSize === b.vocabSize, maxAbsDiff: maxDiff, argmaxAgreement: `${argmaxAgree}/${a.timeSteps}`, transcript: asr.decoder.decode(b.logprobs, b.timeSteps, b.vocabSize).text };
} catch (e) {
  results.web = { ok: false, error: String(e?.message ?? e).slice(0, 500) };
}
console.log('WEB', JSON.stringify(results.web), 'load', results.webLoadMs, 'infer', results.webInferMs);
writeFileSync(join(here, 'spike-results.json'), JSON.stringify(results, null, 1));
console.log('nodeLoadMs', results.nodeLoadMs, 'inputs', results.inputs, 'outputs', results.outputs);
