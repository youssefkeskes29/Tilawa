/**
 * The recitation pipeline: signal -> preprocessing -> ASR -> word alignment.
 *
 * Pure TypeScript. Each stage is timed with the wall clock; nothing is estimated.
 */
import { preprocessForAsr } from './audio';
import { alignRange, alignVerse } from './alignment';
import type { AsrResult, AudioSignal, PreprocessReport, RecitationSession, Verse } from './contracts';

const now = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

const round1 = (x: number) => Math.round(x * 10) / 10;

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Mono + 16 kHz + DC removal (see src/core/audio), timed. Throws if the signal cannot be processed. */
export function runPreprocess(signal: AudioSignal): { report: PreprocessReport; ms: number } {
  const t0 = now();
  const report = preprocessForAsr(signal);
  return { report, ms: round1(now() - t0) };
}

/** Anything with the ASR service's transcribe() (QuranASRService, or a fake in tests). */
export interface Transcriber {
  transcribe(audio16k: Float32Array): Promise<AsrResult>;
}

/**
 * Runs the ASR on session.preprocess.asrInput, then aligns the transcript with
 * the expected verse. Returns a NEW session with asr, alignment and timings filled.
 *
 * Never throws: a failure is stored in `asrError` ('asr_no_speech', 'asr_engine_unavailable',
 * 'align_failed: …', …) and the fields of the stages that did not run stay null.
 *
 * timings.asrMs is the wall time of the whole transcribe() call (inference + CTC
 * decoding + verse matching; it also includes the model load if the service was
 * not loaded yet). The pure model time is asr.inferenceMs.
 */
export async function runRecognition(session: RecitationSession, asr: Transcriber, verses: Verse | Verse[]): Promise<RecitationSession> {
  const list = Array.isArray(verses) ? verses : [verses];
  const out: RecitationSession = {
    ...session,
    timings: { ...session.timings, asrMs: null, alignMs: null, totalMs: null },
    asr: null,
    asrError: null,
    alignment: null,
  };

  const input = session.preprocess?.asrInput;
  if (!input || input.length === 0) {
    out.asrError = 'asr_empty_input';
    return out;
  }

  const t0 = now();
  try {
    const { result, pieces } = await transcribeLong(asr, input);
    out.asr = result;
    out.asrPieces = pieces;
  } catch (e) {
    out.timings.asrMs = round1(now() - t0);
    out.asrError = errorMessage(e);
    return out;
  }
  out.timings.asrMs = round1(now() - t0);

  const t1 = now();
  try {
    if (list.length === 1) {
      out.alignment = alignVerse(list[0], out.asr.text);
    } else {
      const r = alignRange(list, out.asr.text);
      out.alignment = r.alignment;
      out.verseStarts = r.verseStarts;
    }
  } catch (e) {
    out.asrError = `align_failed: ${errorMessage(e)}`;
  }
  out.timings.alignMs = round1(now() - t1);
  out.timings.totalMs = round1(out.timings.preprocessMs + out.timings.asrMs + out.timings.alignMs);
  return out;
}

/**
 * Cut a long 16 kHz clip into pieces of at most `maxSec`, each cut placed at the quietest
 * moment (lowest RMS over a 300 ms window) between `minSec` and `maxSec` after the previous
 * cut, so a cut falls in a pause between words rather than inside one.
 * Returns [start, end) sample ranges covering the whole clip.
 */
export function splitAtPauses(samples: Float32Array, sampleRate = 16000, maxSec = 25, minSec = 10): [number, number][] {
  const n = samples.length;
  const max = Math.floor(maxSec * sampleRate);
  if (n <= max) return [[0, n]];
  const hop = Math.floor(0.05 * sampleRate);
  const frames = Math.ceil(n / hop);
  const energy = new Float64Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    const end = Math.min(n, (f + 1) * hop);
    for (let i = f * hop; i < end; i++) e += samples[i] * samples[i];
    energy[f] = e;
  }
  const win = 6; // 6 × 50 ms = 300 ms
  const ranges: [number, number][] = [];
  let start = 0;
  while (n - start > max) {
    const lo = Math.floor((start + minSec * sampleRate) / hop);
    const hi = Math.floor((start + max) / hop) - win;
    let best = hi;
    let bestE = Infinity;
    for (let f = lo; f <= hi; f++) {
      let e = 0;
      for (let k = 0; k < win; k++) e += energy[f + k];
      if (e < bestE) {
        bestE = e;
        best = f;
      }
    }
    const cut = (best + win / 2) * hop;
    ranges.push([start, cut]);
    start = cut;
  }
  ranges.push([start, n]);
  return ranges;
}

/**
 * Transcribe a clip of any length: one call per piece from `splitAtPauses`, results joined
 * in order. A piece with no speech (a long pause) is skipped; if every piece is silent the
 * error 'asr_no_speech' is thrown, as for a single clip.
 */
export async function transcribeLong(asr: Transcriber, audio16k: Float32Array): Promise<{ result: AsrResult; pieces: number }> {
  const ranges = splitAtPauses(audio16k);
  if (ranges.length === 1) return { result: await asr.transcribe(audio16k), pieces: 1 };
  const parts: AsrResult[] = [];
  for (const [a, b] of ranges) {
    try {
      parts.push(await asr.transcribe(audio16k.subarray(a, b)));
    } catch (e) {
      if (errorMessage(e).includes('asr_no_speech')) continue;
      throw e;
    }
  }
  if (parts.length === 0) throw new Error('asr_no_speech');
  const timeSteps = parts.reduce((t, p) => t + p.timeSteps, 0);
  const matches = parts.map((p) => p.verseMatch);
  const first = matches[0];
  const last = matches[matches.length - 1];
  const sameSurah = first && last && matches.every((m) => m && m.surah === first.surah);
  return {
    pieces: ranges.length,
    result: {
      text: parts.map((p) => p.text).filter(Boolean).join(' '),
      tokenIds: parts.flatMap((p) => p.tokenIds),
      timeSteps,
      vocabSize: parts[0].vocabSize,
      msPerFrame: timeSteps > 0 ? ((audio16k.length / 16000) * 1000) / timeSteps : 0,
      inferenceMs: parts.reduce((t, p) => t + p.inferenceMs, 0),
      verseMatch: sameSurah
        ? {
            surah: first.surah,
            ayah: first.ayah,
            ayahEnd: last.ayahEnd ?? last.ayah,
            score: Math.min(...matches.map((m) => m!.score)),
            trusted: matches.every((m) => m!.trusted),
          }
        : null,
      frameArgmax: parts.flatMap((p) => p.frameArgmax),
      pieces: Object.assign({}, ...parts.map((p) => p.pieces)),
      blankId: parts[0].blankId,
    },
  };
}
