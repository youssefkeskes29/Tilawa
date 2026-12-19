import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

import type { QuranIndex } from '@/src/core/contracts';
import { buildQuranIndex } from '@/src/core/quran';
import { loadQuranData } from '@/src/platform/assets';

interface QuranState {
  index: QuranIndex | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

const QuranContext = createContext<QuranState | null>(null);

/** Loads the Tanzil text once and builds the index (surahs, ayahs, verse lookup). */
export function QuranProvider({ children }: { children: React.ReactNode }) {
  const [index, setIndex] = useState<QuranIndex | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    loadQuranData()
      .then((raw) => {
        if (!cancelled) setIndex(buildQuranIndex(raw));
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => setAttempt((a) => a + 1), []);

  return (
    <QuranContext.Provider value={{ index, error, loading: !index && !error, reload }}>
      {children}
    </QuranContext.Provider>
  );
}

export function useQuran(): QuranState {
  const ctx = useContext(QuranContext);
  if (!ctx) throw new Error('useQuran must be used inside QuranProvider');
  return ctx;
}
