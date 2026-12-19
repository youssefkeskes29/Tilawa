/**
 * Native microphone capture through @tilawi/expo-pcm-recorder: mono, 16 kHz,
 * 100 ms chunks. On Android the native side reads 16-bit PCM from AudioRecord
 * (AudioSource.MIC) and divides by 32768, so JS receives float32 in [-1, 1).
 * Nothing is written to disk; samples stay in memory.
 *
 * The OS permission is requested with expo-audio (the recorder module has no
 * permission API; both use the same RECORD_AUDIO permission).
 */
import { addPcmChunkListener, isPcmRecorderAvailable, startPcmRecording, stopPcmRecording } from '@tilawi/expo-pcm-recorder';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';

import type { AudioSignal, Recorder } from '@/src/core/contracts';

import { chunkDbfs, concatFloat32 } from './levels';

const SAMPLE_RATE = 16000;
const CHUNK_MS = 100;

export async function ensureMicPermission(): Promise<boolean> {
  const current = await getRecordingPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const res = await requestRecordingPermissionsAsync();
  return res.granted;
}

export function createRecorder(): Recorder {
  let chunks: Float32Array[] = [];
  let sub: { remove(): void } | null = null;
  let active = false;
  // Serializes start/stop/cancel so a fast double tap cannot interleave native calls.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const p = queue.then(fn, fn);
    queue = p.catch(() => undefined);
    return p;
  };

  const detach = () => {
    sub?.remove();
    sub = null;
  };

  return {
    available: isPcmRecorderAvailable,

    start(onLevel) {
      return serial(async () => {
        if (!isPcmRecorderAvailable) throw new Error('asr_recorder_unavailable');
        if (active) return;
        // Release a capture that may have been left running, then start clean.
        await stopPcmRecording().catch(() => {});
        try {
          await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        } catch {
          /* not needed on Android; best effort */
        }
        chunks = [];
        detach();
        sub = addPcmChunkListener((samples) => {
          if (samples.length === 0) return;
          const f = Float32Array.from(samples);
          chunks.push(f);
          onLevel?.(chunkDbfs(f), f);
        });
        try {
          await startPcmRecording(SAMPLE_RATE, CHUNK_MS);
        } catch (e) {
          detach();
          throw e;
        }
        active = true;
      });
    },

    stop() {
      return serial(async (): Promise<AudioSignal> => {
        try {
          // Native delivers the remaining audio before this resolves.
          await stopPcmRecording();
        } finally {
          active = false;
          detach();
          try {
            await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
          } catch {
            /* best effort */
          }
        }
        const mono = concatFloat32(chunks);
        chunks = [];
        return {
          channels: [mono],
          sampleRate: SAMPLE_RATE,
          encoding: 'float32 (native recorder, from 16-bit AudioRecord on Android)',
          bitDepth: 16,
          source: 'microphone',
        };
      });
    },

    cancel() {
      return serial(async () => {
        try {
          await stopPcmRecording();
        } catch {
          /* already stopped or unavailable */
        }
        active = false;
        detach();
        chunks = [];
      });
    },
  };
}
