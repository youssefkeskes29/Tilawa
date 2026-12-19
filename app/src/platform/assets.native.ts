/**
 * Native asset loader. The files are bundled with the app (Metro treats .onnx
 * and .bin as assets, see metro.config.js) and resolved with expo-asset.
 *
 * - JSON data ships renamed to .bin so it is not parsed into the JS bundle;
 *   it is read as text and parsed here, once.
 * - The model is copied once to <document>/model/<hash>-<name>, so
 *   onnxruntime gets a stable file path that the OS will not purge
 *   (expo-asset's own copy lives in the cache directory). Older copies are removed.
 */
import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';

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

async function localFile(mod: number): Promise<{ asset: Asset; file: File }> {
  const asset = Asset.fromModule(mod);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  if (!uri) throw new Error(`asset_unavailable: ${asset.name}`);
  return { asset, file: new File(uri) };
}

async function readJson<T>(mod: number): Promise<T> {
  const { asset, file } = await localFile(mod);
  const text = await file.text();
  try {
    return JSON.parse(text) as T;
  } catch (e) {
    throw new Error(`asset_parse_failed: ${asset.name}.${asset.type}: ${e instanceof Error ? e.message : String(e)}`);
  }
}

let quranPromise: Promise<RawQuranVerse[]> | null = null;
export function loadQuranData(): Promise<RawQuranVerse[]> {
  if (!quranPromise) {
    quranPromise = readJson<RawQuranVerse[]>(MODULES.quran).catch((e) => {
      quranPromise = null;
      throw e;
    });
  }
  return quranPromise;
}

let modelPromise: Promise<ModelSource> | null = null;
export function getModelSource(): Promise<ModelSource> {
  if (!modelPromise) {
    modelPromise = ensureModelFile().catch((e) => {
      modelPromise = null;
      throw e;
    });
  }
  return modelPromise;
}

function toPath(uri: string): string {
  return decodeURIComponent(uri.replace(/^file:\/\//, ''));
}

async function ensureModelFile(): Promise<ModelSource> {
  const asset = Asset.fromModule(MODULES.model);
  const dir = new Directory(Paths.document, 'model');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  const tag = asset.hash ?? 'v1';
  const dest = new File(dir, `${tag}-${MODEL_FILE_NAME}`);

  if (!dest.exists || dest.size === 0) {
    await asset.downloadAsync();
    const srcUri = asset.localUri;
    if (!srcUri) throw new Error('asset_unavailable: model');
    const src = new File(srcUri);
    // Copy under a temporary name, then rename: a killed app never leaves a half model.
    const tmp = new File(dir, `${tag}-${MODEL_FILE_NAME}.part`);
    if (tmp.exists) tmp.delete();
    src.copy(tmp);
    tmp.move(dest);
    // expo-asset's copy in the cache directory is no longer needed (saves ~88 MB).
    try {
      if (src.uri.startsWith(Paths.cache.uri) && src.exists) src.delete();
    } catch {
      /* best effort */
    }
    // Remove models from older app versions.
    for (const item of dir.list()) {
      if (item instanceof File && item.uri !== dest.uri) {
        try {
          item.delete();
        } catch {
          /* best effort */
        }
      }
    }
  }
  return { kind: 'path', path: toPath(dest.uri), sizeBytes: dest.size || null };
}

let asrPromise: Promise<AsrAssetsLoaded> | null = null;
export function loadAsrAssets(): Promise<AsrAssetsLoaded> {
  if (!asrPromise) {
    asrPromise = (async () => {
      const [vocab, quranCtcTokens, quran, model] = await Promise.all([
        readJson<Record<string, string>>(MODULES.vocab),
        readJson<Record<string, number[]>>(MODULES.ctc),
        loadQuranData(),
        getModelSource(),
      ]);
      return { vocab, quranCtcTokens, quran, modelSizeBytes: model.sizeBytes };
    })().catch((e) => {
      asrPromise = null;
      throw e;
    });
  }
  return asrPromise;
}
