# Module API (agreed between the parallel workstreams)

Types live in `src/core/contracts.ts`. Each module exposes the functions below from its `index.ts`.
Import with the `@/` alias (tsconfig maps `@/*` to the app root), e.g. `import { fft } from '@/src/core/dsp'`.
Core modules (`src/core/**`) are pure TypeScript: no React, no React Native, no Expo imports, so Vitest runs them in Node.

## `src/core/audio` (owner: DSP workstream)
- `decodeWav(bytes: Uint8Array): AudioSignal` (PCM 8/16/24/32-bit int and 32-bit float, any channel count; throws `Error('invalid_wav: …')`)
- `encodeWav(mono: Float32Array, sampleRate: number): Uint8Array` (16-bit PCM, for playback)
- `toMono(signal: AudioSignal): Float32Array` (average of channels)
- `resample(x: Float32Array, fromRate: number, toRate: number): Float32Array` (windowed-sinc low-pass + interpolation; identity when rates are equal)
- `removeDc(x: Float32Array): Float32Array`
- `normalizePeak(x: Float32Array, targetPeak?: number): { samples: Float32Array; gain: number }` (for display only)
- `computeStats(x: Float32Array, sampleRate: number): SignalStats`
- `validateRecording(x: Float32Array, sampleRate: number): ValidationResult`
- `preprocessForAsr(signal: AudioSignal): PreprocessReport`
- `waveformEnvelope(x: Float32Array, buckets: number, start?: number, end?: number): { min: Float32Array; max: Float32Array }`

## `src/core/dsp` (owner: DSP workstream)
- `nextPow2(n: number): number`
- `fftInPlace(re: Float64Array | Float32Array, im: Float64Array | Float32Array): void` (radix-2, length power of 2)
- `makeWindow(type: WindowType, length: number): Float32Array`
- `computeSpectrum(x: Float32Array, sampleRate: number, opts?: { fftSize?: number; window?: WindowType; start?: number; length?: number; maxPeaks?: number }): SpectrumResult`
- `computeStft(x: Float32Array, sampleRate: number, opts?: { frameLength?: number; hopLength?: number; fftSize?: number; window?: WindowType }): StftResult` (defaults: 25 ms frame, 10 ms hop, Hann, fftSize = nextPow2(frameLength))
- `hzToMel(hz: number): number`, `melToHz(mel: number): number` (HTK formula 2595 log10(1 + f/700))
- `melFilterBank(nMels: number, fftSize: number, sampleRate: number, fMin?: number, fMax?: number): { weights: Float32Array; centerFreqsHz: Float32Array; numBins: number }`
- `computeMel(stft: StftResult, opts?: { nMels?: number; fMin?: number; fMax?: number }): MelResult` (defaults: 80 Mels, 0 Hz, sampleRate/2)

## `src/core/quran` (owner: text workstream)
- `buildQuranIndex(raw: RawQuranVerse[]): QuranIndex`
- `splitVerseWords(verse: Verse): { display: string[]; compare: string[] }` (same length; `display` = Uthmani words to show, `compare` = normalized keys)

## `src/core/alignment` (owner: text workstream)
- `normalizeArabic(text: string): string`
- `tokenizeArabic(text: string): string[]`
- `levenshtein<T>(a: T[], b: T[], eq?: (x: T, y: T) => boolean): number`
- `editDistanceMatrix(a: string[], b: string[]): number[][]` (for the worked example in the Lab)
- `alignWords(expectedDisplay: string[], expectedCompare: string[], recognized: string[]): AlignmentResult`
- `alignVerse(verse: Verse, recognizedText: string): AlignmentResult`
- `wordErrorRate(ref: string[], hyp: string[]): number`, `charErrorRate(ref: string, hyp: string): number`

## `src/core/asr` + `src/core/pipeline.ts` + `src/platform` (owner: ASR / platform workstream)
- `src/core/asr`: `class QuranASRService { constructor(opts: { loadAssets: () => Promise<{ vocab; quranCtcTokens; quran; modelSizeBytes: number | null }>; createRunner: () => Promise<{ runner: AsrRunner; provider: string; fileName: string }> }); state: AsrState; load(): Promise<ModelInfo>; transcribe(audio16k: Float32Array): Promise<AsrResult> }`
- `src/core/pipeline.ts`: `runPreprocess(signal) → { report: PreprocessReport; ms: number }`, `runRecognition(session, asr, verse) → RecitationSession` (fills asr, alignment, timings; never throws, puts errors in `asrError`)
- `src/platform/recorder` (`.native.ts` / `.web.ts`): `createRecorder(): Recorder`, `ensureMicPermission(): Promise<boolean>`
- `src/platform/player` (`.native.ts` / `.web.ts`): `playMono(samples: Float32Array, sampleRate: number): Promise<{ stop(): void }>`
- `src/platform/assets` (`.native.ts` / `.web.ts`): `loadQuranData(): Promise<RawQuranVerse[]>`, plus the loaders used by the ASR service
- `src/platform/asr.ts`: `getAsrService(): QuranASRService` (singleton, created lazily)
- `src/platform/fileImport` (optional): pick a WAV file and return an `AudioSignal`

## `app/` routes, `src/ui`, `src/state` (owner: UI workstream)
- `src/state/session.tsx`: React context holding the sessions (in memory only), `useSessions()`, delete controls.
