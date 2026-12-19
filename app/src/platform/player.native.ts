/**
 * Native playback: the samples are written as a 16-bit WAV (encodeWav from the
 * audio module) to the cache directory, played with expo-audio, and the file
 * is deleted as soon as playback ends or is stopped (privacy: no recording is
 * kept on disk).
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { File, Paths } from 'expo-file-system';

import { encodeWav } from '@/src/core/audio';

let current: { stop(): void } | null = null;

export async function playMono(samples: Float32Array, sampleRate: number): Promise<{ stop(): void }> {
  current?.stop();
  const file = new File(Paths.cache, `qa-play-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}.wav`);
  file.write(encodeWav(samples, sampleRate));

  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
  } catch {
    /* best effort */
  }

  let player: AudioPlayer | null = null;
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    try {
      player?.pause();
    } catch {
      /* ignore */
    }
    try {
      player?.remove();
    } catch {
      /* ignore */
    }
    try {
      if (file.exists) file.delete();
    } catch {
      /* ignore */
    }
    if (current === handle) current = null;
  };
  const handle = { stop: cleanup };

  try {
    player = createAudioPlayer({ uri: file.uri });
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) cleanup();
    });
    player.play();
  } catch (e) {
    cleanup();
    throw e;
  }
  current = handle;
  return handle;
}
