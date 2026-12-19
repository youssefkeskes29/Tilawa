/**
 * Node-only helpers for the ASR tests: read the real model data files from
 * assets/model (run `npm run fetch-assets` first). Not imported by app code.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import type { AsrAssetsLoaded } from './QuranASRService';

export const APP_ROOT = resolve(__dirname, '..', '..', '..');
export const MODEL_DIR = join(APP_ROOT, 'assets', 'model');
export const MODEL_FILE = 'fastconformer_full_mixed.onnx';
export const MODEL_PATH = join(MODEL_DIR, MODEL_FILE);

export const hasTextAssets = ['vocab.json', 'quran_ctc_tokens.json', 'quran.json'].every((f) => existsSync(join(MODEL_DIR, f)));

let cached: AsrAssetsLoaded | null = null;
export function readTextAssets(): AsrAssetsLoaded {
  if (!cached) {
    const read = (f: string) => JSON.parse(readFileSync(join(MODEL_DIR, f), 'utf8'));
    cached = {
      vocab: read('vocab.json'),
      quranCtcTokens: read('quran_ctc_tokens.json'),
      quran: read('quran.json'),
      modelSizeBytes: existsSync(MODEL_PATH) ? statSync(MODEL_PATH).size : null,
    };
  }
  return cached;
}
