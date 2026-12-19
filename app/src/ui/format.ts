/** Number formatting helpers (French conventions: comma decimal separator). */

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n == null || Number.isNaN(n)) return '—';
  if (n === -Infinity) return '−∞';
  if (n === Infinity) return '+∞';
  return n.toFixed(digits).replace('.', ',').replace('-', '−');
}

export function fmtMs(ms: number | null | undefined): string {
  if (ms == null) return '—';
  if (ms >= 1000) return `${fmt(ms / 1000, 2)} s`;
  return `${fmt(ms, 0)} ms`;
}

export function fmtDuration(s: number): string {
  if (!Number.isFinite(s)) return '—';
  if (s < 60) return `${fmt(s, 2)} s`;
  const m = Math.floor(s / 60);
  return `${m} min ${fmt(s - m * 60, 1)} s`;
}

export function fmtClock(ms: number): string {
  const total = Math.max(0, ms) / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export function fmtHz(hz: number): string {
  if (hz >= 1000) return `${fmt(hz / 1000, hz >= 10000 ? 1 : 2)} kHz`;
  return `${fmt(hz, hz < 10 ? 2 : 0)} Hz`;
}

export function fmtDb(db: number | null | undefined, digits = 1): string {
  if (db == null) return '—';
  return `${fmt(db, digits)} dB`;
}

export function fmtPct(r: number | null | undefined, digits = 1): string {
  if (r == null || Number.isNaN(r)) return '—';
  return `${fmt(r * 100, digits)} %`;
}

export function fmtBytes(b: number | null | undefined): string {
  if (b == null) return 'inconnue';
  if (b >= 1024 * 1024) return `${fmt(b / (1024 * 1024), 1)} Mo`;
  if (b >= 1024) return `${fmt(b / 1024, 0)} ko`;
  return `${b} o`;
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');
}

export function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
