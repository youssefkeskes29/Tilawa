/**
 * Shared contracts between the modules of Quran Audio.
 *
 * Every module codes against these types. Change them only in agreement with
 * the orchestrator: the UI, DSP, text and ASR modules are written in parallel.
 *
 * Rule for every value below: it is computed from real samples or real model
 * output. Nothing is invented; an estimated value says so in its name or docs.
 */

/** Decoded audio, one Float32Array per channel, samples in [-1, 1]. */
export interface AudioSignal {
  channels: Float32Array[];
  sampleRate: number;
  /** e.g. 'pcm_s16le', 'pcm_f32le', 'float32 (Web Audio)', 'float32 (native recorder)'. */
  encoding: string;
  /** Bits per sample of the source, null when the source does not expose it. */
  bitDepth: number | null;
  source: 'microphone' | 'file';
}

export interface SilenceRegion { startS: number; endS: number }

/** Measured properties of a mono signal. */
export interface SignalStats {
  numSamples: number;
  sampleRate: number;
  durationS: number;
  peak: number; // max |x|
  peakDbfs: number; // 20 log10(peak), -Infinity for silence
  rms: number;
  rmsDbfs: number;
  clippedSamples: number; // |x| >= 0.999
  clippingRatio: number; // clippedSamples / numSamples
  silenceRegions: SilenceRegion[]; // frames under the silence threshold, merged
  silenceRatio: number;
  silenceThresholdDbfs: number;
  /** ESTIMATED: RMS of the quietest 10% of 30 ms frames. */
  noiseFloorDbfsEstimate: number;
  /** ESTIMATED: speech-frame RMS over noise-floor RMS, in dB. null when no valid estimate. */
  snrDbEstimate: number | null;
}

export type ValidationCode = 'empty' | 'too_short' | 'silent' | 'clipping' | 'too_long';
export interface ValidationIssue { code: ValidationCode; severity: 'error' | 'warning'; message: string }
export interface ValidationResult { ok: boolean; issues: ValidationIssue[] }

export interface PreprocessStep {
  id: 'mono' | 'resample' | 'dc' | 'normalize';
  title: string;
  applied: boolean;
  /** Plain-language reason it was or was not applied. */
  reason: string;
  before: { sampleRate: number; channels: number; numSamples: number; durationS: number; peak: number; rms: number };
  after: { sampleRate: number; channels: number; numSamples: number; durationS: number; peak: number; rms: number };
}

export interface PreprocessReport {
  steps: PreprocessStep[];
  /** Mono, 16 kHz, float32: exactly what is sent to the model. Not peak-normalized (the model graph normalizes features itself). */
  asrInput: Float32Array;
  asrSampleRate: 16000;
  /** Mono signal at the ORIGINAL sample rate (for before/after comparison). */
  monoOriginal: Float32Array;
  originalSampleRate: number;
  statsBefore: SignalStats;
  statsAfter: SignalStats;
  validation: ValidationResult;
}

export type WindowType = 'hann' | 'hamming' | 'rectangular';

export interface SpectrumResult {
  fftSize: number;
  sampleRate: number;
  resolutionHz: number; // sampleRate / fftSize
  freqsHz: Float32Array; // length fftSize/2 + 1
  magnitudeDb: Float32Array; // same length, dB re full scale
  peaks: { freqHz: number; magnitudeDb: number }[]; // strongest local maxima, descending
  window: WindowType;
}

export interface StftResult {
  frameLength: number;
  hopLength: number;
  fftSize: number;
  window: WindowType;
  sampleRate: number;
  numFrames: number;
  numBins: number; // fftSize/2 + 1
  timesS: Float32Array; // centre time of each frame
  freqsHz: Float32Array;
  /** Row-major [numFrames][numBins] power in dB (10 log10(|X|^2 + eps)). */
  powerDb: Float32Array;
}

export interface MelResult {
  nMels: number;
  numFrames: number;
  fMinHz: number;
  fMaxHz: number;
  centerFreqsHz: Float32Array; // length nMels
  /** Row-major [nMels][numBins] triangular weights (for drawing the filter bank). */
  filterBank: Float32Array;
  numBins: number;
  /** Row-major [numFrames][nMels], log10 of Mel energies (+ eps). */
  logMel: Float32Array;
}

/** A raw record from quran.json (Tanzil text, verbatim; never modified). */
export interface RawQuranVerse {
  surah: number;
  ayah: number;
  text_uthmani: string;
  text_clean?: string;
  surah_name: string;
  surah_name_en: string;
}

export interface SurahInfo { number: number; nameAr: string; nameEn: string; ayahCount: number }
export interface Verse {
  surah: number;
  ayah: number;
  /** text_uthmani with only the BOM stripped: this is what is DISPLAYED. */
  text: string;
  /** text_clean (plain letters, Tanzil): used only as a comparison key. */
  textClean: string;
}

export interface QuranIndex {
  surahs: SurahInfo[]; // 114, in order
  getSurah(n: number): SurahInfo | undefined;
  getAyahs(surah: number): Verse[];
  getVerse(surah: number, ayah: number): Verse | undefined;
}

export type AlignOpType = 'match' | 'substitute' | 'delete' | 'insert';
/** delete = an expected word that is missing; insert = an extra recognized word. */
export interface AlignOp {
  type: AlignOpType;
  expected?: string; // original (displayed) expected word
  recognized?: string;
  expectedIndex?: number;
  recognizedIndex?: number;
  /** substitute only: true when the words are close enough to be coloured green (see alignment/align.ts). WER still counts it. */
  nearMatch?: boolean;
}

export interface AlignmentResult {
  ops: AlignOp[];
  counts: { match: number; substitute: number; delete: number; insert: number };
  expectedCount: number;
  recognizedCount: number;
  wer: number; // (S + D + I) / N, N = expected words
  cer: number; // character-level on normalized text without spaces
  /**
   * Per expected (displayed) word, for colouring the verse.
   * 'optional' = the basmala prefix of ayah 1 (surahs other than 1 and 9) when the reciter did not say it: neutral colour, not counted.
   */
  wordStatus: ('matched' | 'missing' | 'substituted' | 'optional')[];
  /** Number of leading expected words treated as an optional basmala prefix and excluded from N (0 when none). */
  optionalPrefixWords: number;
  normalizedExpected: string[];
  normalizedRecognized: string[];
}

export interface AsrRunnerOutput { logprobs: Float32Array; timeSteps: number; vocabSize: number }
export interface AsrRunner { run(audio16k: Float32Array): Promise<AsrRunnerOutput> }

export interface ModelInfo {
  name: string; // 'Tilawi FastConformer (CTC)'
  architecture: string;
  fileName: string;
  sizeBytes: number | null;
  provider: string; // 'onnxruntime-react-native (CPU)' | 'onnxruntime-web (WASM)'
  loadMs: number;
  vocabSize: number;
  blankId: number;
}

export interface AsrResult {
  text: string; // greedy CTC transcript, normalized by the decoder
  tokenIds: number[];
  timeSteps: number;
  vocabSize: number;
  /** Measured: audio duration (ms) / timeSteps. */
  msPerFrame: number;
  inferenceMs: number;
  /** Best verse found by the Tilawi matcher and whether its trust gate accepted it. Score is a text-match score, NOT a model confidence. */
  verseMatch: { surah: number; ayah: number; ayahEnd: number | null; score: number; trusted: boolean } | null;
  /** Argmax token per frame (for the CTC visualisation): id and its log-probability. */
  frameArgmax: { id: number; logprob: number }[];
  /** Token id -> piece, only for the ids present in frameArgmax and tokenIds. */
  pieces: Record<number, string>;
  blankId: number;
}

export type AsrState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; info: ModelInfo }
  | { status: 'unavailable'; reason: string };

export interface Recorder {
  available: boolean;
  /** onLevel receives live RMS in dBFS (~ -60..0) and the latest chunk of samples for a live waveform. */
  start(onLevel?: (dbfs: number, chunk: Float32Array) => void): Promise<void>;
  stop(): Promise<AudioSignal>;
  cancel(): Promise<void>;
}

export interface RecitationSession {
  id: string;
  surah: number;
  ayah: number;
  /** Last ayah of a multi-verse recitation (absent for a single verse). */
  ayahEnd?: number;
  /** For a range: index of each verse's first word in alignment.wordStatus. */
  verseStarts?: number[];
  /** Number of pieces the recording was cut into for the model (1 for short clips). */
  asrPieces?: number;
  createdAt: number;
  signal: AudioSignal;
  preprocess: PreprocessReport;
  timings: { preprocessMs: number; asrMs: number | null; alignMs: number | null; totalMs: number | null };
  asr: AsrResult | null;
  asrError: string | null;
  alignment: AlignmentResult | null;
}
