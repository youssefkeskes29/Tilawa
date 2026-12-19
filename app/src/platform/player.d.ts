/** Playback of a mono buffer: player.native.ts (temp WAV + expo-audio) / player.web.ts (AudioBuffer). */
export function playMono(samples: Float32Array, sampleRate: number): Promise<{ stop(): void }>;
