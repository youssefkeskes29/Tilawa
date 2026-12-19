/**
 * Bundled data files (model + Tanzil text + CTC tables).
 * Implementations: assets.native.ts (expo-asset + expo-file-system) and assets.web.ts (fetch).
 */
import type { AsrAssetsLoaded } from '@/src/core/asr';
import type { RawQuranVerse } from '@/src/core/contracts';

export const MODEL_FILE_NAME: string;

/** Where the ONNX model can be read from on this platform. */
export type ModelSource =
  | { kind: 'path'; path: string; sizeBytes: number | null }
  | { kind: 'buffer'; buffer: Uint8Array; sizeBytes: number };

/** The Tanzil verse records (quran.json), parsed once and cached. */
export function loadQuranData(): Promise<RawQuranVerse[]>;

/** Text-side ASR assets (vocab, CTC tables, verses) and the model's size. Cached. */
export function loadAsrAssets(): Promise<AsrAssetsLoaded>;

/**
 * The model: a stable local file path on native (copied once to the document
 * directory), the bytes on web. On web the bytes are handed over once and then
 * released by the loader (call again to re-fetch).
 */
export function getModelSource(): Promise<ModelSource>;
