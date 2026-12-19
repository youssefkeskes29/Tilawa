import { useCallback, useEffect, useRef, useState } from 'react';

import type { RecitationSession, ValidationIssue, Verse } from '@/src/core/contracts';
import { runPreprocess, runRecognition } from '@/src/core/pipeline';
import { getAsrService } from '@/src/platform/asr';
import { createRecorder, ensureMicPermission } from '@/src/platform/recorder';
import { useSessions } from '@/src/state/session';

export type RecitationStage =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'recording' }
  | { kind: 'preprocessing' }
  | { kind: 'loadingModel'; sessionId: string }
  | { kind: 'recognizing'; sessionId: string }
  | { kind: 'done'; sessionId: string }
  | { kind: 'invalid'; sessionId: string; issues: ValidationIssue[] }
  | { kind: 'error'; code: ErrorCode; message: string; detail?: string; sessionId?: string };

export type ErrorCode = 'permission' | 'unavailable' | 'recorder' | 'preprocess' | 'model' | 'no_speech' | 'asr';

export interface LiveData {
  levelDbfs: number;
  /** Envelope of the last chunks: one [min, max] pair per chunk. */
  envelope: { min: number; max: number }[];
  elapsedMs: number;
}

const LIVE_BUCKETS = 160;

const tick = (ms = 30) => new Promise<void>((r) => setTimeout(r, ms));

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

/** Human message for an asrError string coming from runRecognition. */
export function describeAsrError(err: string): { code: ErrorCode; message: string } {
  if (err.includes('asr_no_speech')) {
    return {
      code: 'no_speech',
      message: "Aucune parole n'a été reconnue dans l'enregistrement. Rapprochez-vous du micro et réessayez.",
    };
  }
  if (/model|load|onnx|unavailable|fetch/i.test(err)) {
    return { code: 'model', message: "Le modèle n'a pas pu être chargé." };
  }
  return { code: 'asr', message: 'La reconnaissance a échoué.' };
}

/**
 * The recording → preprocess → ASR → alignment flow for one verse or a range of verses.
 * Every number shown later comes from the real recording and the real model output.
 */
export function useRecitation(verses: Verse[]) {
  const verse = verses[0];
  const { addSession, updateSession, setExtras } = useSessions();
  const [stage, setStage] = useState<RecitationStage>({ kind: 'idle' });
  const [live, setLive] = useState<LiveData>({ levelDbfs: -90, envelope: [], elapsedMs: 0 });
  const recorderRef = useRef<ReturnType<typeof createRecorder> | null>(null);
  const envRef = useRef<{ min: number; max: number }[]>([]);
  const levelRef = useRef(-90);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingRef = useRef(false);

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopTimer();
      if (recordingRef.current) {
        recordingRef.current = false;
        recorderRef.current?.cancel().catch(() => {});
      }
    };
  }, []);

  const getRecorder = () => {
    if (!recorderRef.current) recorderRef.current = createRecorder();
    return recorderRef.current;
  };

  const start = useCallback(async () => {
    setStage({ kind: 'starting' });
    let recorder: ReturnType<typeof createRecorder>;
    try {
      recorder = getRecorder();
    } catch (e) {
      setStage({ kind: 'error', code: 'unavailable', message: "L'enregistreur audio n'est pas disponible sur cet appareil.", detail: errMsg(e) });
      return;
    }
    if (!recorder.available) {
      setStage({
        kind: 'error',
        code: 'unavailable',
        message: "Aucun micro n'est disponible ici (navigateur sans accès au micro, ou appareil sans micro).",
      });
      return;
    }
    let granted = false;
    try {
      granted = await ensureMicPermission();
    } catch (e) {
      setStage({ kind: 'error', code: 'permission', message: "L'accès au micro a été refusé.", detail: errMsg(e) });
      return;
    }
    if (!granted) {
      setStage({
        kind: 'error',
        code: 'permission',
        message: "L'accès au micro a été refusé. Autorisez le micro dans les réglages puis réessayez.",
      });
      return;
    }
    envRef.current = [];
    levelRef.current = -90;
    try {
      await recorder.start((dbfs, chunk) => {
        levelRef.current = dbfs;
        let mn = 0;
        let mx = 0;
        for (let i = 0; i < chunk.length; i++) {
          const v = chunk[i];
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
        const env = envRef.current;
        env.push({ min: mn, max: mx });
        if (env.length > LIVE_BUCKETS) env.splice(0, env.length - LIVE_BUCKETS);
      });
    } catch (e) {
      setStage({ kind: 'error', code: 'recorder', message: "L'enregistrement n'a pas pu démarrer.", detail: errMsg(e) });
      return;
    }
    recordingRef.current = true;
    startRef.current = Date.now();
    setLive({ levelDbfs: -90, envelope: [], elapsedMs: 0 });
    setStage({ kind: 'recording' });
    stopTimer();
    timerRef.current = setInterval(() => {
      setLive({ levelDbfs: levelRef.current, envelope: envRef.current.slice(), elapsedMs: Date.now() - startRef.current });
    }, 80);
  }, []);

  const cancel = useCallback(async () => {
    stopTimer();
    if (recordingRef.current) {
      recordingRef.current = false;
      try {
        await recorderRef.current?.cancel();
      } catch {
        /* ignore */
      }
    }
    setStage({ kind: 'idle' });
  }, []);

  const stop = useCallback(async () => {
    if (!recordingRef.current || !verse) return;
    recordingRef.current = false;
    stopTimer();
    const recorder = recorderRef.current!;
    setStage({ kind: 'preprocessing' });
    let session: RecitationSession;
    try {
      const signal = await recorder.stop();
      await tick();
      const { report, ms } = runPreprocess(signal);
      session = {
        id: newId(),
        surah: verse.surah,
        ayah: verse.ayah,
        ...(verses.length > 1 ? { ayahEnd: verses[verses.length - 1].ayah } : {}),
        createdAt: Date.now(),
        signal,
        preprocess: report,
        timings: { preprocessMs: ms, asrMs: null, alignMs: null, totalMs: null },
        asr: null,
        asrError: null,
        alignment: null,
      };
    } catch (e) {
      setStage({ kind: 'error', code: 'preprocess', message: "L'enregistrement n'a pas pu être traité.", detail: errMsg(e) });
      return;
    }
    addSession(session);

    if (!session.preprocess.validation.ok) {
      setStage({ kind: 'invalid', sessionId: session.id, issues: session.preprocess.validation.issues });
      return;
    }

    const asr = getAsrService();
    let modelLoadMs: number | null = null;
    if (asr.state.status !== 'ready') {
      setStage({ kind: 'loadingModel', sessionId: session.id });
      await tick();
      const t0 = Date.now();
      try {
        const info = await asr.load();
        modelLoadMs = info.loadMs ?? Date.now() - t0;
        setExtras(session.id, { modelLoadMs, modelInfo: info });
      } catch (e) {
        const reason = errMsg(e);
        const failed = { ...session, asrError: `model_unavailable: ${reason}` };
        updateSession(failed);
        setStage({ kind: 'error', code: 'model', message: "Le modèle n'a pas pu être chargé.", detail: reason, sessionId: session.id });
        return;
      }
    } else {
      setExtras(session.id, { modelLoadMs: null, modelInfo: asr.state.info });
    }

    setStage({ kind: 'recognizing', sessionId: session.id });
    await tick();
    const done = await runRecognition(session, asr, verses);
    updateSession(done);
    if (done.asrError) {
      const d = describeAsrError(done.asrError);
      setStage({ kind: 'error', code: d.code, message: d.message, detail: done.asrError, sessionId: session.id });
      return;
    }
    setStage({ kind: 'done', sessionId: session.id });
  }, [verse, verses, addSession, updateSession, setExtras]);

  const reset = useCallback(() => setStage({ kind: 'idle' }), []);

  return { stage, live, start, stop, cancel, reset };
}
