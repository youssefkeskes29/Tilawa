/**
 * onnxruntime-web (WASM) runner.
 *
 * The runtime is NOT bundled by Metro: scripts/copy-ort-wasm.mjs copies
 * ort.wasm.min.js, ort-wasm-simd-threaded.mjs and ort-wasm-simd-threaded.wasm
 * into public/ort/, and they are loaded from the app's own origin (/ort/...).
 * Nothing is fetched from a CDN.
 *
 * Threads: multi-threaded WASM needs SharedArrayBuffer, which browsers only
 * expose to cross-origin-isolated pages (COOP/COEP headers). Otherwise 1 thread.
 */
import type { Env, InferenceSession, Tensor } from 'onnxruntime-web';

import type { AsrRunnerHandle } from '@/src/core/asr';
import type { AsrRunner } from '@/src/core/contracts';

import { MODEL_FILE_NAME, getModelSource } from './assets';

const ORT_BASE = '/ort/';

type OrtGlobal = { InferenceSession: typeof InferenceSession; Tensor: typeof Tensor; env: Env };
let ortPromise: Promise<OrtGlobal> | null = null;

function loadOrt(): Promise<OrtGlobal> {
  if (!ortPromise) {
    ortPromise = new Promise<OrtGlobal>((resolve, reject) => {
      if (typeof document === 'undefined') {
        reject(new Error('asr_engine_unavailable: no DOM'));
        return;
      }
      const w = window as unknown as { ort?: OrtGlobal };
      if (w.ort) {
        resolve(w.ort);
        return;
      }
      const s = document.createElement('script');
      s.src = `${ORT_BASE}ort.wasm.min.js`;
      s.async = true;
      s.onload = () => (w.ort ? resolve(w.ort) : reject(new Error('asr_engine_unavailable: ort global missing')));
      s.onerror = () => reject(new Error(`asr_engine_unavailable: cannot load ${s.src} (run npm run copy-ort-wasm)`));
      document.head.appendChild(s);
    }).catch((e) => {
      ortPromise = null;
      throw e;
    });
  }
  return ortPromise;
}

export async function createRunner(): Promise<AsrRunnerHandle> {
  if (typeof WebAssembly === 'undefined') throw new Error('asr_engine_unavailable: WebAssembly not supported');
  const ort = await loadOrt();
  const isolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated === true;
  const threads = isolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
  ort.env.wasm.wasmPaths = ORT_BASE;
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.proxy = false;

  const source = await getModelSource();
  if (source.kind !== 'buffer') throw new Error('asr_model_source_unsupported');
  const session = await ort.InferenceSession.create(source.buffer, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all',
  });

  const audioName = session.inputNames.find((n) => /audio|signal|input/i.test(n)) ?? session.inputNames[0];
  const lengthName = session.inputNames.find((n) => /len/i.test(n)) ?? session.inputNames[1];
  const outputName = session.outputNames[0];

  const runner: AsrRunner = {
    async run(audio: Float32Array) {
      const results = await session.run({
        [audioName]: new ort.Tensor('float32', audio, [1, audio.length]),
        [lengthName]: new ort.Tensor('int64', BigInt64Array.from([BigInt(audio.length)]), [1]),
      });
      const out = results[outputName];
      const dims = out.dims;
      const data = out.data as Float32Array;
      return { logprobs: data, timeSteps: Number(dims[dims.length - 2]), vocabSize: Number(dims[dims.length - 1]) };
    },
  };
  return {
    runner,
    provider: `onnxruntime-web ${ort.env.versions?.web ?? ''} (WASM, ${threads} thread${threads > 1 ? 's' : ''})`.replace('  ', ' '),
    fileName: MODEL_FILE_NAME,
  };
}
