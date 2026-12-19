/**
 * Sequential colour map (dark → emerald → gold → ivory) and a tiny BMP encoder,
 * so a decimated heatmap can be drawn as ONE image on every platform.
 */

const STOPS: [number, number, number][] = [
  [14, 20, 18],
  [16, 58, 50],
  [24, 104, 84],
  [92, 150, 100],
  [196, 172, 86],
  [246, 236, 200],
];

export function colormap(t: number): [number, number, number] {
  const v = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(v));
  const f = v - i;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64(bytes: Uint8Array): string {
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + '==';
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + '=';
  }
  return out;
}

/**
 * Encode an RGB image as a 24-bit BMP data URI.
 * pixel(x, y) returns [r, g, b] with y = 0 at the TOP row.
 */
export function bmpDataUri(w: number, h: number, pixel: (x: number, y: number) => [number, number, number]): string {
  const rowSize = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + rowSize * h;
  const buf = new Uint8Array(size);
  const dv = new DataView(buf.buffer);
  buf[0] = 0x42;
  buf[1] = 0x4d;
  dv.setUint32(2, size, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true);
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true); // positive: bottom-up rows
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true);
  dv.setUint32(34, rowSize * h, true);
  dv.setInt32(38, 2835, true);
  dv.setInt32(42, 2835, true);
  for (let row = 0; row < h; row++) {
    const y = h - 1 - row;
    let o = 54 + row * rowSize;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = pixel(x, y);
      buf[o++] = b | 0;
      buf[o++] = g | 0;
      buf[o++] = r | 0;
    }
  }
  return `data:image/bmp;base64,${base64(buf)}`;
}
