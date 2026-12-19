/** Optional: pick a WAV file and decode it (fileImport.native.ts / fileImport.web.ts). */
import type { AudioSignal } from '@/src/core/contracts';

/** Resolves null when the user cancels. Throws Error('invalid_wav: …') for a non-WAV / unsupported file. */
export function pickWavFile(): Promise<{ name: string; signal: AudioSignal } | null>;
