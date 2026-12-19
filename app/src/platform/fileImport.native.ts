/** Native WAV import with expo-file-system's picker; the bytes are decoded in memory (decodeWav). */
import { File } from 'expo-file-system';

import { decodeWav } from '@/src/core/audio';
import type { AudioSignal } from '@/src/core/contracts';

export async function pickWavFile(): Promise<{ name: string; signal: AudioSignal } | null> {
  let picked: Awaited<ReturnType<typeof File.pickFileAsync>>;
  try {
    picked = await File.pickFileAsync(undefined, 'audio/*');
  } catch (e) {
    // The picker rejects when the user closes it without choosing a file.
    if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return null;
    throw e;
  }
  const file = Array.isArray(picked) ? picked[0] : picked;
  if (!file) return null;
  const bytes = await file.bytes();
  const name = decodeURIComponent(file.uri.split('/').pop() ?? 'audio.wav');
  return { name, signal: decodeWav(bytes) };
}
