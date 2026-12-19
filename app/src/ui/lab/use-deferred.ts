import { useEffect, useState } from 'react';

/**
 * Runs a heavy synchronous computation after interactions/rendering, so the UI stays responsive.
 * Keeps the previous value while a new one is being computed.
 */
export function useDeferred<T>(fn: () => T, deps: unknown[]): { value: T | null; pending: boolean; error: string | null } {
  const [state, setState] = useState<{ value: T | null; pending: boolean; error: string | null }>({ value: null, pending: true, error: null });

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, pending: true }));
    // A plain timer (not InteractionManager: on web it relies on requestIdleCallback,
    // which may never fire in a background tab) lets the pending state paint first.
    const timer = setTimeout(() => {
      if (cancelled) return;
      try {
        const v = fn();
        if (!cancelled) setState({ value: v, pending: false, error: null });
      } catch (e) {
        if (!cancelled) setState({ value: null, pending: false, error: e instanceof Error ? e.message : String(e) });
      }
    }, 32);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
