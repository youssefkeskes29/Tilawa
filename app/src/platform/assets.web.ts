/**
 * Web asset loader: the bundled files are served by Metro / the static export
 * (expo-asset gives their URL) and fetched from the app's own origin.
 */
import { Asset } from 'expo-asset';

import type { AsrAssetsLoaded } from '@/src/core/asr';
import type { RawQuranVerse } from '@/src/core/contracts';

import type { ModelSource } from './assets';

export const MODEL_FILE_NAME = 'fastconformer_full_mixed.onnx';

/* eslint-disable @typescript-eslint/no-require-imports */
const MODULES = {
  model: require('../../assets/model/fastconformer_full_mixed.onnx'),
  vocab: require('../../assets/model/vocab.bin'),
  ctc: require('../../assets/model/quran_ctc_tokens.bin'),
  quran: require('../../assets/model/quran.bin'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

function urlOf(mod: number): string {
  const a = Asset.fromModule(mod);
  if (!a.uri) throw new Error(`asset_unavailable: ${a.name}`);
  return a.uri;
}

async function fetchOk(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`asset_fetch_failed: HTTP ${res.status} for ${url}`);
  return res;
}

async function fetchJson<T>(mod: number): Promise<T> {
  const res = await fetchOk(urlOf(mod));
  return JSON.parse(await res.text()) as T;
}

let quranPromise: Promise<RawQuranVerse[]> | null = null;
export function loadQuranData(): Promise<RawQuranVerse[]> {
  if (!quranPromise) {
    quranPromise = fetchJson<RawQuranVerse[]>(MODULES.quran).catch((e) => {
      quranPromise = null;
      throw e;
    });
  }
  return quranPromise;
}

// The model bytes are fetched once and kept only until the runner has built its
// session (getModelSource hands them over and drops the reference).
let modelBytes: Promise<Uint8Array> | null = null;
function fetchModel(): Promise<Uint8Array> {
  if (!modelBytes) {
    modelBytes = fetchOk(urlOf(MODULES.model))
      .then(async (r) => new Uint8Array(await r.arrayBuffer()))
      .catch((e) => {
        modelBytes = null;
        throw e;
      });
  }
  return modelBytes;
}

export async function getModelSource(): Promise<ModelSource> {
  const buffer = await fetchModel();
  modelBytes = null;
  return { kind: 'buffer', buffer, sizeBytes: buffer.byteLength };
}

let asrPromise: Promise<AsrAssetsLoaded> | null = null;
export function loadAsrAssets(): Promise<AsrAssetsLoaded> {
  if (!asrPromise) {
    asrPromise = (async () => {
      const [vocab, quranCtcTokens, quran, model] = await Promise.all([
        fetchJson<Record<string, string>>(MODULES.vocab),
        fetchJson<Record<string, number[]>>(MODULES.ctc),
        loadQuranData(),
        fetchModel(),
      ]);
      return { vocab, quranCtcTokens, quran, modelSizeBytes: model.byteLength };
    })().catch((e) => {
      asrPromise = null;
      throw e;
    });
  }
  return asrPromise;
}
