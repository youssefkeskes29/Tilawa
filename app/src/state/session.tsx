import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

import type { ModelInfo, RecitationSession } from '@/src/core/contracts';

/**
 * UI-side extras that are not part of the RecitationSession contract.
 * modelLoadMs is the measured load time when THIS recitation triggered the model load
 * (null when the model was already in memory).
 */
export interface SessionExtras {
  modelLoadMs: number | null;
  modelInfo: ModelInfo | null;
}

interface SessionState {
  sessions: RecitationSession[]; // most recent first
  extras: Record<string, SessionExtras>;
  currentId: string | null;
  current: RecitationSession | null;
  /** Last verse opened in the workspace this session (for « Continuer »). */
  lastVerse: { surah: number; ayah: number } | null;
  getSession: (id: string | undefined | null) => RecitationSession | null;
  addSession: (s: RecitationSession) => void;
  updateSession: (s: RecitationSession) => void;
  setExtras: (id: string, extras: Partial<SessionExtras>) => void;
  deleteSession: (id: string) => void;
  clearSessions: () => void;
  setCurrentId: (id: string | null) => void;
  setLastVerse: (surah: number, ayah: number) => void;
}

const SessionContext = createContext<SessionState | null>(null);

/** In-memory only: nothing is written to disk or sent anywhere. */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<RecitationSession[]>([]);
  const [extras, setExtrasMap] = useState<Record<string, SessionExtras>>({});
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [lastVerse, setLastVerseState] = useState<{ surah: number; ayah: number } | null>(null);

  const addSession = useCallback((s: RecitationSession) => {
    setSessions((prev) => [s, ...prev.filter((p) => p.id !== s.id)]);
    setCurrentId(s.id);
  }, []);

  const updateSession = useCallback((s: RecitationSession) => {
    setSessions((prev) => prev.map((p) => (p.id === s.id ? s : p)));
  }, []);

  const setExtras = useCallback((id: string, e: Partial<SessionExtras>) => {
    setExtrasMap((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? { modelLoadMs: null, modelInfo: null }), ...e },
    }));
  }, []);

  const deleteSession = useCallback((id: string) => {
    setSessions((prev) => prev.filter((p) => p.id !== id));
    setExtrasMap((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setCurrentId((cur) => (cur === id ? null : cur));
  }, []);

  const clearSessions = useCallback(() => {
    setSessions([]);
    setExtrasMap({});
    setCurrentId(null);
  }, []);

  const setLastVerse = useCallback((surah: number, ayah: number) => {
    setLastVerseState((prev) => (prev && prev.surah === surah && prev.ayah === ayah ? prev : { surah, ayah }));
  }, []);

  const value = useMemo<SessionState>(() => {
    const getSession = (id: string | undefined | null) => (id ? sessions.find((s) => s.id === id) ?? null : null);
    return {
      sessions,
      extras,
      currentId,
      current: getSession(currentId) ?? sessions[0] ?? null,
      lastVerse,
      getSession,
      addSession,
      updateSession,
      setExtras,
      deleteSession,
      clearSessions,
      setCurrentId,
      setLastVerse,
    };
  }, [sessions, extras, currentId, lastVerse, addSession, updateSession, setExtras, deleteSession, clearSessions, setLastVerse]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSessions(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSessions must be used inside SessionProvider');
  return ctx;
}
