/** Microphone capture: recorder.native.ts (@tilawi/expo-pcm-recorder) / recorder.web.ts (Web Audio). */
import type { Recorder } from '@/src/core/contracts';

export function createRecorder(): Recorder;
/** Resolves true when the microphone may be used (asks the user if needed). */
export function ensureMicPermission(): Promise<boolean>;
