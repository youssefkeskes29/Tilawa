import type { AudioSignal } from '../contracts';

/**
 * WAV (RIFF/WAVE) reader and writer.
 *
 * Layout of a WAV file (all integers little-endian):
 *   "RIFF" <u32 size> "WAVE"
 *   then a list of chunks: <4-char id> <u32 size> <size bytes> (+1 pad byte if size is odd)
 *     "fmt "  audio format (1 = PCM integer, 3 = IEEE float, 0xFFFE = EXTENSIBLE),
 *             channels, sample rate, byte rate, block align, bits per sample
 *     "data"  interleaved samples: frame 0 (ch0, ch1, …), frame 1, …
 *   other chunks (LIST, fact, cue, …) are skipped.
 */

const FORMAT_PCM = 1;
const FORMAT_FLOAT = 3;
const FORMAT_EXTENSIBLE = 0xfffe;

function fail(why: string): never {
  throw new Error(`invalid_wav: ${why}`);
}

function fourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

/**
 * Decode a WAV file into float samples in [-1, 1], one array per channel.
 *
 * Integer PCM is scaled by the full-scale value: 8-bit is unsigned (offset 128,
 * x = (b − 128) / 128), 16/24/32-bit are signed two's complement
 * (x = v / 2^{bits−1}). 32-bit float is copied as is.
 * Throws Error('invalid_wav: …') on malformed or unsupported input.
 */
export function decodeWav(bytes: Uint8Array): AudioSignal {
  if (!(bytes instanceof Uint8Array)) fail('input is not a byte array');
  if (bytes.length < 12) fail(`file too small (${bytes.length} bytes)`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (fourCC(view, 0) !== 'RIFF') fail('missing RIFF header');
  if (fourCC(view, 8) !== 'WAVE') fail('RIFF file is not WAVE');

  let format: { audioFormat: number; channels: number; sampleRate: number; blockAlign: number; bitsPerSample: number } | null = null;
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const id = fourCC(view, offset);
    const size = view.getUint32(offset + 4, true);
    const body = offset + 8;
    if (id === 'fmt ') {
      if (size < 16 || body + 16 > bytes.length) fail('fmt chunk too short');
      let audioFormat = view.getUint16(body, true);
      const channels = view.getUint16(body + 2, true);
      const sampleRate = view.getUint32(body + 4, true);
      const blockAlign = view.getUint16(body + 12, true);
      const bitsPerSample = view.getUint16(body + 14, true);
      if (audioFormat === FORMAT_EXTENSIBLE) {
        // WAVE_FORMAT_EXTENSIBLE: the real format is the first 2 bytes of the SubFormat GUID (offset 24).
        if (size < 40 || body + 26 > bytes.length) fail('EXTENSIBLE fmt chunk too short');
        audioFormat = view.getUint16(body + 24, true);
      }
      format = { audioFormat, channels, sampleRate, blockAlign, bitsPerSample };
    } else if (id === 'data') {
      dataOffset = body;
      // Some recorders write a wrong size (0 or 0xFFFFFFFF when streaming): clamp to the file.
      dataSize = Math.min(size, bytes.length - body);
      if (size === 0) dataSize = bytes.length - body;
      break; // data is normally the last chunk we need
    }
    offset = body + size + (size % 2); // chunks are padded to an even size
  }

  if (!format) fail('no fmt chunk');
  if (dataOffset < 0) fail('no data chunk');
  const { audioFormat, channels, sampleRate, bitsPerSample } = format;
  if (channels < 1) fail('zero channels');
  if (sampleRate < 1) fail('invalid sample rate');
  const isFloat = audioFormat === FORMAT_FLOAT;
  if (audioFormat !== FORMAT_PCM && !isFloat) fail(`unsupported audio format ${audioFormat}`);
  if (isFloat && bitsPerSample !== 32) fail(`unsupported float bit depth ${bitsPerSample}`);
  if (!isFloat && ![8, 16, 24, 32].includes(bitsPerSample)) fail(`unsupported PCM bit depth ${bitsPerSample}`);

  const bytesPerSample = bitsPerSample / 8;
  const frameBytes = bytesPerSample * channels;
  const numFrames = Math.floor(dataSize / frameBytes);
  const out: Float32Array[] = [];
  for (let c = 0; c < channels; c++) out.push(new Float32Array(numFrames));

  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < channels; c++) {
      const p = dataOffset + i * frameBytes + c * bytesPerSample;
      let v: number;
      if (isFloat) v = view.getFloat32(p, true);
      else if (bitsPerSample === 8) v = (view.getUint8(p) - 128) / 128;
      else if (bitsPerSample === 16) v = view.getInt16(p, true) / 32768;
      else if (bitsPerSample === 24) {
        // Assemble 3 little-endian bytes, then sign-extend from bit 23.
        let s = view.getUint8(p) | (view.getUint8(p + 1) << 8) | (view.getUint8(p + 2) << 16);
        if (s & 0x800000) s -= 0x1000000;
        v = s / 8388608;
      } else v = view.getInt32(p, true) / 2147483648;
      out[c][i] = v;
    }
  }

  return {
    channels: out,
    sampleRate,
    encoding: isFloat ? 'pcm_f32le' : bitsPerSample === 8 ? 'pcm_u8' : `pcm_s${bitsPerSample}le`,
    bitDepth: bitsPerSample,
    source: 'file',
  };
}

/**
 * Encode a mono signal as a 16-bit PCM WAV (44-byte header + data), for playback.
 * Each sample is quantized with the same full scale as decodeWav:
 * q = round(x · 32768), clamped to the int16 range [−32768, 32767].
 * Quantization error ≤ 0.5/32768 (1/32768 at x = +1): ≈ 96 dB of dynamic range.
 */
export function encodeWav(mono: Float32Array, sampleRate: number): Uint8Array {
  const dataBytes = mono.length * 2;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  const writeStr = (o: number, s: string) => {
    for (let i = 0; i < 4; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, FORMAT_PCM, true);
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < mono.length; i++) {
    const q = Math.round(mono[i] * 32768);
    view.setInt16(44 + 2 * i, Math.max(-32768, Math.min(32767, q)), true);
  }
  return bytes;
}
