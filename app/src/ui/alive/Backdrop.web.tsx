import React, { useEffect, useRef } from 'react';

import { useTheme } from '@/hooks/use-theme';

type Mote = { x: number; y: number; z: number; r: number; ph: number; sp: number; vy: number };

const CELL = 112;

function drawKhatam(g: CanvasRenderingContext2D, cell: number, stroke: string, width: number) {
  const h = cell / 2;
  const r = cell * 0.27;
  const d = r * Math.SQRT2;
  g.strokeStyle = stroke;
  g.lineWidth = width;
  g.beginPath();
  g.rect(h - r, h - r, 2 * r, 2 * r);
  g.moveTo(h, h - d);
  g.lineTo(h + d, h);
  g.lineTo(h, h + d);
  g.lineTo(h - d, h);
  g.closePath();
  // connect the star to the tile edges so neighbouring tiles form one lattice
  g.moveTo(h - r, h - r); g.lineTo(0, 0);
  g.moveTo(h + r, h - r); g.lineTo(cell, 0);
  g.moveTo(h - r, h + r); g.lineTo(0, cell);
  g.moveTo(h + r, h + r); g.lineTo(cell, cell);
  g.moveTo(h, h - d); g.lineTo(h, 0);
  g.moveTo(h + d, h); g.lineTo(cell, h);
  g.moveTo(h, h + d); g.lineTo(h, cell);
  g.moveTo(h - d, h); g.lineTo(0, h);
  g.stroke();
  g.beginPath();
  g.arc(h, h, r * 0.55, 0, Math.PI * 2);
  g.stroke();
}

function tile(dpr: number, stroke: string, width: number) {
  const t = document.createElement('canvas');
  t.width = t.height = Math.round(CELL * dpr);
  const g = t.getContext('2d')!;
  g.scale(dpr, dpr);
  drawKhatam(g, CELL, stroke, width);
  return t;
}

function sprite(rgb: string) {
  const s = document.createElement('canvas');
  s.width = s.height = 64;
  const g = s.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${rgb},1)`);
  grad.addColorStop(0.18, `rgba(${rgb},0.85)`);
  grad.addColorStop(0.45, `rgba(${rgb},0.18)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return s;
}

/** Fixed canvas behind the app: rotating lattice, dust with pointer parallax, spotlight under the pointer. */
export function Backdrop() {
  const { scheme } = useTheme();
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dark = scheme === 'dark';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pal = dark
      ? { top: '#0B3628', mid: '#05201A', base: '#020D0A', line: 'rgba(226,189,98,0.075)', lit: 'rgba(246,220,146,0.55)', dust: '246,220,146', light: 'rgba(226,189,98,0.10)' }
      : { top: '#FBF4E2', mid: '#F1E7CF', base: '#E4D5B2', line: 'rgba(122,92,30,0.085)', lit: 'rgba(122,82,18,0.42)', dust: '176,128,36', light: 'rgba(255,246,214,0.55)' };

    let w = 0;
    let h = 0;
    let dpr = 1;
    let dim: HTMLCanvasElement;
    let lit: HTMLCanvasElement;
    let dimPat: CanvasPattern | null = null;
    let litPat: CanvasPattern | null = null;
    const glow = sprite(pal.dust);
    const SPOT = 560;
    const spot = document.createElement('canvas');
    const sctx = spot.getContext('2d')!;
    let motes: Mote[] = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      spot.width = spot.height = Math.round(SPOT * dpr);
      dim = tile(dpr, pal.line, 1);
      lit = tile(dpr, pal.lit, 1.1);
      dimPat = ctx.createPattern(dim, 'repeat');
      litPat = sctx.createPattern(lit, 'repeat');
      const n = Math.round(Math.min(160, (w * h) / (dark ? 8000 : 16000)));
      motes = Array.from({ length: n }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        z: 0.25 + Math.random() * 0.75,
        r: 0.6 + Math.random() * (dark ? 2.2 : 1.6),
        ph: Math.random() * Math.PI * 2,
        sp: 0.4 + Math.random() * 1.4,
        vy: 2 + Math.random() * 7,
      }));
    };

    const ptr = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0 };
    let t0 = performance.now();
    let last = t0;
    let raf = 0;
    let dirty = true;

    const lattice = (g: CanvasRenderingContext2D, pat: CanvasPattern | null, t: number, ox: number, oy: number) => {
      if (!pat) return;
      const diag = Math.hypot(w, h);
      g.save();
      g.translate(w / 2 - ox, h * 0.42 - oy);
      g.rotate(reduce ? 0.12 : 0.12 + t * 0.000006);
      g.fillStyle = pat;
      g.fillRect(-diag, -diag, diag * 2, diag * 2);
      g.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min(64, now - last) / 1000;
      last = now;
      const t = now - t0;
      const k = reduce ? 1 : 1 - Math.pow(0.0025, dt);
      ptr.x += (ptr.tx - ptr.x) * k;
      ptr.y += (ptr.ty - ptr.y) * k;
      ptr.a += (ptr.ta - ptr.a) * (reduce ? 1 : 1 - Math.pow(0.02, dt));
      const px = (ptr.x - w / 2) / Math.max(w, 1);
      const py = (ptr.y - h / 2) / Math.max(h, 1);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.18, 0, w * 0.5, h * 0.4, Math.max(w, h) * 0.9);
      bg.addColorStop(0, pal.top);
      bg.addColorStop(0.45, pal.mid);
      bg.addColorStop(1, pal.base);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const lx = px * 18;
      const ly = py * 18;
      lattice(ctx, dimPat, t, lx, ly);

      // z scales drift and parallax
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      for (const m of motes) {
        if (!reduce) {
          m.y -= m.vy * m.z * dt;
          m.x += Math.sin(t * 0.0002 * m.sp + m.ph) * 4 * dt;
          if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        }
        const tw = reduce ? 0.7 : 0.45 + 0.55 * Math.sin(t * 0.001 * m.sp + m.ph);
        const x = m.x - px * 60 * m.z;
        const y = m.y - py * 60 * m.z;
        const s = m.r * 6 * (0.6 + m.z * 0.6);
        ctx.globalAlpha = Math.max(0, tw) * (dark ? 0.55 : 0.35) * m.z;
        ctx.drawImage(glow, x - s / 2, y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (ptr.a > 0.01) {
        const sx = ptr.x - SPOT / 2;
        const sy = ptr.y - SPOT / 2;
        sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sctx.globalCompositeOperation = 'source-over';
        sctx.clearRect(0, 0, SPOT, SPOT);
        sctx.save();
        sctx.translate(-sx, -sy);
        lattice(sctx, litPat, t, lx, ly);
        sctx.restore();
        sctx.globalCompositeOperation = 'destination-in';
        const m = sctx.createRadialGradient(SPOT / 2, SPOT / 2, 0, SPOT / 2, SPOT / 2, SPOT / 2);
        m.addColorStop(0, 'rgba(0,0,0,1)');
        m.addColorStop(0.5, 'rgba(0,0,0,0.45)');
        m.addColorStop(1, 'rgba(0,0,0,0)');
        sctx.fillStyle = m;
        sctx.fillRect(0, 0, SPOT, SPOT);
        const halo = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, SPOT * 0.6);
        halo.addColorStop(0, pal.light);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = ptr.a;
        ctx.fillStyle = halo;
        ctx.fillRect(ptr.x - SPOT, ptr.y - SPOT, SPOT * 2, SPOT * 2);
        ctx.drawImage(spot, sx, sy, SPOT, SPOT);
        ctx.globalAlpha = 1;
      }

      const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      v.addColorStop(0, 'rgba(0,0,0,0)');
      v.addColorStop(1, dark ? 'rgba(0,0,0,0.55)' : 'rgba(90,62,16,0.16)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);

      dirty = false;
      const settling = Math.abs(ptr.tx - ptr.x) + Math.abs(ptr.ty - ptr.y) > 0.5 || Math.abs(ptr.ta - ptr.a) > 0.01;
      if (!reduce || settling || dirty) raf = requestAnimationFrame(frame);
      else raf = 0;
    };

    const kick = () => {
      if (!raf && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      ptr.tx = e.clientX;
      ptr.ty = e.clientY;
      if (ptr.a === 0 && ptr.ta === 0) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
      ptr.ta = 1;
      kick();
    };
    const onLeave = () => { ptr.ta = 0; kick(); };
    const onResize = () => { resize(); dirty = true; kick(); };
    const onVis = () => {
      if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
      else kick();
    };

    resize();
    ptr.x = ptr.tx = w / 2;
    ptr.y = ptr.ty = h / 2;
    t0 = performance.now() - 40000 * Math.random();
    kick();
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [scheme]);

  return (
    <canvas
      ref={ref}
      aria-hidden
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 0, display: 'block' }}
    />
  );
}
