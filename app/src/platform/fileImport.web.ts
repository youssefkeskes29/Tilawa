/** Web WAV import through a hidden <input type="file">; decoded in memory (decodeWav), nothing is uploaded. */
import { decodeWav } from '@/src/core/audio';
import type { AudioSignal } from '@/src/core/contracts';

export function pickWavFile(): Promise<{ name: string; signal: AudioSignal } | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.wav,audio/wav,audio/x-wav,audio/wave';
    input.style.display = 'none';
    let settled = false;
    const finish = () => {
      settled = true;
      input.remove();
    };
    input.onchange = async () => {
      const f = input.files?.[0];
      finish();
      if (!f) return resolve(null);
      try {
        resolve({ name: f.name, signal: decodeWav(new Uint8Array(await f.arrayBuffer())) });
      } catch (e) {
        reject(e);
      }
    };
    // 'cancel' fires in recent browsers when the dialog is closed without a choice.
    input.addEventListener('cancel', () => {
      if (!settled) {
        finish();
        resolve(null);
      }
    });
    document.body.appendChild(input);
    input.click();
  });
}
