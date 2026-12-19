/**
 * QuranASRService: the app's wrapper around @tilawi/quran-asr.
 *
 * Pure TypeScript (no React Native / Expo imports): the model runtime and the
 * asset loading are injected, so the same class runs with onnxruntime-react-native
 * on the phone, onnxruntime-web in the browser and onnxruntime-node in tests.
 *
 * State machine: idle -> loading -> ready | unavailable (a later load() retries).
 *
 * Every number it returns is measured: loadMs and inferenceMs are wall-clock
 * times, msPerFrame is (audio duration) / (number of model output frames), and
 * frameArgmax is read from the model's real log-probabilities.
 */
import { createAsrSession, detectSpeech, type AsrSession, type CtcTokenTable } from '@tilawi/quran-asr';

import type { AsrResult, AsrRunner, AsrState, ModelInfo } from '../contracts';

/** CTC blank id of the Tilawi FastConformer vocabulary (ids 0..1023 + blank). */
export const DEFAULT_BLANK_ID = 1024;
export const ASR_SAMPLE_RATE = 16000;

export interface AsrAssetsLoaded {
  /** CTC token id -> SentencePiece piece. */
  vocab: Record<string, string>;
  /** "surah:ayah:ayahEnd" -> CTC token ids. */
  quranCtcTokens: CtcTokenTable;
  /** Raw Tanzil verse records. */
  quran: unknown[];
  modelSizeBytes: number | null;
}

export interface AsrRunnerHandle {
  runner: AsrRunner;
  /** e.g. 'onnxruntime-react-native (CPU)' | 'onnxruntime-web (WASM)'. */
  provider: string;
  fileName: string;
}

export interface QuranASRServiceOptions {
  loadAssets: () => Promise<AsrAssetsLoaded>;
  createRunner: () => Promise<AsrRunnerHandle>;
  blankId?: number;
  /** Clock in ms; defaults to performance.now() (Date.now() as a fallback). */
  now?: () => number;
}

/** Measured split of the last successful load (not part of the shared contract). */
export interface AsrLoadBreakdown {
  assetsMs: number;
  runnerMs: number;
  indexMs: number;
  totalMs: number;
}

const defaultNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export class QuranASRService {
  state: AsrState = { status: 'idle' };
  lastLoadBreakdown: AsrLoadBreakdown | null = null;

  private readonly opts: QuranASRServiceOptions;
  private readonly now: () => number;
  private readonly blankId: number;
  private session: AsrSession | null = null;
  private vocab: Record<string, string> = {};
  private loading: Promise<ModelInfo> | null = null;
  private listeners = new Set<(s: AsrState) => void>();

  constructor(opts: QuranASRServiceOptions) {
    this.opts = opts;
    this.now = opts.now ?? defaultNow;
    this.blankId = opts.blankId ?? DEFAULT_BLANK_ID;
  }

  /** Subscribe to state changes (returns an unsubscribe function). */
  subscribe(listener: (s: AsrState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private setState(s: AsrState) {
    this.state = s;
    for (const l of this.listeners) {
      try {
        l(s);
      } catch {
        /* a listener error must not break the service */
      }
    }
  }

  /** Load the assets and the model once. Concurrent calls share one attempt; a failure can be retried. */
  load(): Promise<ModelInfo> {
    if (this.state.status === 'ready') return Promise.resolve(this.state.info);
    if (this.loading) return this.loading;
    this.setState({ status: 'loading' });
    this.loading = this.doLoad()
      .then((info) => {
        this.setState({ status: 'ready', info });
        return info;
      })
      .catch((e: unknown) => {
        this.session = null;
        this.setState({ status: 'unavailable', reason: errorMessage(e) });
        throw e;
      })
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }

  private async doLoad(): Promise<ModelInfo> {
    const t0 = this.now();
    const assets = await this.opts.loadAssets();
    const t1 = this.now();
    const handle = await this.opts.createRunner();
    const t2 = this.now();
    const session = createAsrSession(handle.runner, {
      vocab: assets.vocab,
      quranCtcTokens: assets.quranCtcTokens,
      quran: assets.quran,
      blankId: this.blankId,
    });
    const t3 = this.now();
    this.session = session;
    this.vocab = assets.vocab;
    this.lastLoadBreakdown = { assetsMs: t1 - t0, runnerMs: t2 - t1, indexMs: t3 - t2, totalMs: t3 - t0 };

    let maxId = this.blankId;
    for (const k of Object.keys(assets.vocab)) {
      const n = Number(k);
      if (Number.isFinite(n) && n > maxId) maxId = n;
    }
    return {
      name: 'Tilawi FastConformer (CTC)',
      architecture: 'FastConformer encoder + CTC head (log-mel front end inside the ONNX graph), SentencePiece vocabulary',
      fileName: handle.fileName,
      sizeBytes: assets.modelSizeBytes,
      provider: handle.provider,
      loadMs: Math.round(t3 - t0),
      vocabSize: maxId + 1,
      blankId: this.blankId,
    };
  }

  /**
   * Transcribe a mono 16 kHz float32 clip. Loads the model first if needed.
   * Throws Error('asr_no_speech') when the clip has no speech (checked before inference).
   */
  async transcribe(audio16k: Float32Array): Promise<AsrResult> {
    if (!detectSpeech(audio16k, { sampleRate: ASR_SAMPLE_RATE })) throw new Error('asr_no_speech');
    if (!this.session) await this.load();
    const session = this.session;
    if (!session) throw new Error('asr_engine_unavailable');

    const t0 = this.now();
    const raw = await session.transcribeRaw(audio16k);
    const inferenceMs = this.now() - t0;

    const { logprobs, timeSteps, vocabSize, blankId } = raw.acoustic;
    const frameArgmax: { id: number; logprob: number }[] = new Array(timeSteps);
    for (let t = 0; t < timeSteps; t++) {
      const off = t * vocabSize;
      let best = 0;
      let bestVal = logprobs[off];
      for (let v = 1; v < vocabSize; v++) {
        const x = logprobs[off + v];
        if (x > bestVal) {
          bestVal = x;
          best = v;
        }
      }
      frameArgmax[t] = { id: best, logprob: bestVal };
    }

    const pieces: Record<number, string> = {};
    const addPiece = (id: number) => {
      if (id in pieces) return;
      pieces[id] = this.vocab[String(id)] ?? (id === blankId ? '<blank>' : '');
    };
    for (const f of frameArgmax) addPiece(f.id);
    for (const id of raw.tokenIds) addPiece(id);

    const audioMs = (audio16k.length / ASR_SAMPLE_RATE) * 1000;
    const g = raw.bestGuess;
    return {
      text: raw.text,
      tokenIds: raw.tokenIds,
      timeSteps,
      vocabSize,
      msPerFrame: timeSteps > 0 ? audioMs / timeSteps : 0,
      inferenceMs: Math.round(inferenceMs),
      verseMatch: g ? { surah: g.surah, ayah: g.ayah, ayahEnd: g.ayah_end, score: g.score, trusted: g.trusted } : null,
      frameArgmax,
      pieces,
      blankId,
    };
  }
}
