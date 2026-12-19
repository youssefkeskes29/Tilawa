import { useEffect } from 'react';

import { useTheme } from '@/hooks/use-theme';

const CSS = `
:root { color-scheme: var(--qa-scheme); }
html, body { background: var(--qa-bg); }
::selection { background: var(--qa-selection); color: inherit; }
* { scrollbar-width: thin; scrollbar-color: var(--qa-line) transparent; }
*::-webkit-scrollbar { width: 9px; height: 9px; }
*::-webkit-scrollbar-thumb { background: var(--qa-line); border-radius: 9px; border: 2px solid transparent; background-clip: padding-box; }
:focus-visible { outline: 1.5px solid var(--qa-gold) !important; outline-offset: 3px; border-radius: 10px; }
input, textarea { caret-color: var(--qa-gold); }

html.qa-cursor, html.qa-cursor * { cursor: none !important; }
html.qa-cursor input, html.qa-cursor textarea { cursor: text !important; }
.qa-dot, .qa-ring { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 2147483000; opacity: 0; will-change: transform; }
.qa-dot { width: 6px; height: 6px; margin: -3px 0 0 -3px; border-radius: 50%; background: var(--qa-foil); box-shadow: 0 0 10px 1px var(--qa-glow); transition: opacity .3s, width .25s, height .25s, margin .25s; }
.qa-ring { width: 34px; height: 34px; border-radius: 999px; border: 1px solid var(--qa-gold);
  transition: opacity .3s, width .35s cubic-bezier(.2,.8,.2,1), height .35s cubic-bezier(.2,.8,.2,1), border-radius .35s, background-color .3s, border-color .3s; }
html.qa-cursor .qa-dot, html.qa-cursor .qa-ring { opacity: 1; }
html.qa-cursor.qa-out .qa-dot, html.qa-cursor.qa-out .qa-ring, html.qa-cursor.qa-text .qa-dot, html.qa-cursor.qa-text .qa-ring { opacity: 0; }
.qa-ring.is-hover { width: 58px; height: 58px; background: var(--qa-glow); border-color: transparent; }
.qa-ring.is-stuck { background: transparent; border-color: var(--qa-gold); }
.qa-ring.is-down { width: 26px; height: 26px; }
.qa-dot.is-hover { width: 4px; height: 4px; margin: -2px 0 0 -2px; }

[data-magnetic] { translate: var(--mag-x, 0px) var(--mag-y, 0px); transition: translate .45s cubic-bezier(.2,.8,.2,1); }
[data-tilt] { transform: perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); transition: transform .6s cubic-bezier(.2,.8,.2,1); }
[data-tilt].is-tilting { transition: transform .12s linear; }
[data-foil] { position: relative; overflow: hidden; }
[data-foil]::after { content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; opacity: 0;
  background:
    radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), var(--qa-glow), transparent 60%),
    linear-gradient(112deg, transparent 32%, var(--qa-sheen) 46%, rgba(255,255,255,.22) 50%, var(--qa-sheen) 54%, transparent 68%);
  background-size: 100% 100%, 260% 100%; background-position: 0 0, 130% 0; background-repeat: no-repeat;
  transition: opacity .5s ease, background-position 1.1s cubic-bezier(.2,.8,.2,1); }
[data-foil]:hover::after { opacity: 1; background-position: 0 0, -30% 0; }
[data-foiltext] { background-image: linear-gradient(100deg, var(--qa-gold) 0%, var(--qa-gold) 38%, var(--qa-foil) 48%, #fff7dc 50%, var(--qa-foil) 52%, var(--qa-gold) 62%, var(--qa-gold) 100%);
  background-size: 300% 100%; background-position: 100% 0; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  animation: qa-foil 9s cubic-bezier(.45,0,.2,1) 1.2s infinite; }
@keyframes qa-foil { 0% { background-position: 100% 0; } 35%, 100% { background-position: 0% 0; } }
[data-glow] { transition: text-shadow .4s ease, color .4s ease; }
[data-glow]:hover { text-shadow: 0 0 18px var(--qa-glow); }

@media (prefers-reduced-motion: reduce) {
  [data-magnetic], [data-tilt] { translate: none !important; transform: none !important; transition: none !important; }
  [data-foiltext] { animation: none; background-position: 0 0; }
  [data-foil]::after { transition: opacity .2s; }
}
`;

const INTERACTIVE = '[role="button"],[role="link"],[role="radio"],[role="switch"],[role="checkbox"],[role="tab"],a,button,[data-magnetic],[data-tilt]';

/** Global web styles, custom cursor, and the pointer handling behind fx('magnetic' | 'tilt' | 'foil'). */
export function Cursor() {
  const { c, scheme } = useTheme();

  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty('--qa-scheme', scheme);
    r.setProperty('--qa-bg', c.bg);
    r.setProperty('--qa-gold', c.gold);
    r.setProperty('--qa-foil', c.foil);
    r.setProperty('--qa-glow', c.glow);
    r.setProperty('--qa-line', c.borderStrong);
    r.setProperty('--qa-selection', c.selection);
    r.setProperty('--qa-sheen', scheme === 'dark' ? 'rgba(246,220,146,0.16)' : 'rgba(255,240,196,0.55)');
  }, [c, scheme]);

  useEffect(() => {
    let style = document.getElementById('qa-fx') as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = 'qa-fx';
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const root = document.documentElement;
    const dot = document.createElement('div');
    const ring = document.createElement('div');
    dot.className = 'qa-dot';
    ring.className = 'qa-ring';
    if (fine) {
      document.body.append(dot, ring);
      root.classList.add('qa-cursor', 'qa-out');
    }

    const p = { x: -100, y: -100 };
    const rp = { x: -100, y: -100 };
    let stuck: HTMLElement | null = null;
    let tilt: HTMLElement | null = null;
    let raf = 0;

    const release = () => {
      if (stuck) {
        stuck.style.setProperty('--mag-x', '0px');
        stuck.style.setProperty('--mag-y', '0px');
        stuck = null;
        ring.classList.remove('is-stuck');
        ring.style.width = ring.style.height = ring.style.borderRadius = '';
      }
    };
    const untilt = () => {
      if (tilt) {
        tilt.classList.remove('is-tilting');
        tilt.style.setProperty('--rx', '0deg');
        tilt.style.setProperty('--ry', '0deg');
        tilt = null;
      }
    };

    const loop = () => {
      let tx = p.x;
      let ty = p.y;
      if (stuck) {
        const b = stuck.getBoundingClientRect();
        tx = b.left + b.width / 2;
        ty = b.top + b.height / 2;
      }
      const k = reduce ? 1 : 0.2;
      rp.x += (tx - rp.x) * k;
      rp.y += (ty - rp.y) * k;
      dot.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      const rw = ring.offsetWidth;
      const rh = ring.offsetHeight;
      ring.style.transform = `translate3d(${rp.x - rw / 2}px, ${rp.y - rh / 2}px, 0)`;
      raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      p.x = e.clientX;
      p.y = e.clientY;
      root.classList.remove('qa-out');
      const target = e.target as Element | null;
      const text = !!target?.closest('input,textarea,[contenteditable="true"]');
      root.classList.toggle('qa-text', text);
      const hit = target?.closest(INTERACTIVE) as HTMLElement | null;
      const disabled = hit?.getAttribute('aria-disabled') === 'true';
      ring.classList.toggle('is-hover', !!hit && !disabled);
      dot.classList.toggle('is-hover', !!hit && !disabled);

      const mag = disabled ? null : (target?.closest('[data-magnetic]') as HTMLElement | null);
      if (mag !== stuck) release();
      if (mag && !reduce) {
        const b = mag.getBoundingClientRect();
        const dx = (e.clientX - (b.left + b.width / 2)) * 0.22;
        const dy = (e.clientY - (b.top + b.height / 2)) * 0.3;
        mag.style.setProperty('--mag-x', `${Math.max(-10, Math.min(10, dx))}px`);
        mag.style.setProperty('--mag-y', `${Math.max(-8, Math.min(8, dy))}px`);
        stuck = mag;
        ring.classList.add('is-stuck');
        ring.style.width = `${b.width + 12}px`;
        ring.style.height = `${b.height + 12}px`;
        ring.style.borderRadius = getComputedStyle(mag).borderRadius || '999px';
      }

      const tl = target?.closest('[data-tilt],[data-foil]') as HTMLElement | null;
      if (tl !== tilt) untilt();
      if (tl) {
        const b = tl.getBoundingClientRect();
        const x = (e.clientX - b.left) / b.width;
        const y = (e.clientY - b.top) / b.height;
        tl.style.setProperty('--mx', `${x * 100}%`);
        tl.style.setProperty('--my', `${y * 100}%`);
        if (tl.hasAttribute('data-tilt') && !reduce) {
          tl.classList.add('is-tilting');
          tl.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
          tl.style.setProperty('--ry', `${(x - 0.5) * 9}deg`);
        }
        tilt = tl;
      }
    };
    const onDown = () => ring.classList.add('is-down');
    const onUp = () => ring.classList.remove('is-down');
    const onLeave = () => {
      root.classList.add('qa-out');
      release();
      untilt();
    };

    if (fine) raf = requestAnimationFrame(loop);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    root.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointerleave', onLeave);
      root.classList.remove('qa-cursor', 'qa-out', 'qa-text');
      dot.remove();
      ring.remove();
    };
  }, []);

  return null;
}
