import { useCallback, useEffect, useRef, useState } from 'react';
import type { Slide } from '../../shared/types.ts';
import { api, ApiError } from '../api.ts';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const MAX_HISTORY = 20;

export function useSlideWorkspace(
  presentationId: number | null,
  initialSlides: Slide[],
  onGlobalApiError: (err: ApiError) => void
) {
  const [slides, setSlides] = useState<Slide[]>(initialSlides);
  const [past, setPast] = useState<Slide[][]>([]);
  const [future, setFuture] = useState<Slide[][]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasPendingChanges, setHasPendingChanges] = useState(false);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const latestSlidesRef = useRef<Slide[]>(initialSlides);
  const saveEpochRef = useRef(0);

  useEffect(() => {
    latestSlidesRef.current = slides;
  }, [slides]);

  // Reset workspace when switching presentations or initial load completes
  const resetFromServer = useCallback((serverSlides: Slide[]) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (activeAbortRef.current) activeAbortRef.current.abort();
    setSlides(serverSlides);
    latestSlidesRef.current = serverSlides;
    setPast([]);
    setFuture([]);
    setSaveStatus('idle');
    setSaveError(null);
    setHasPendingChanges(false);
  }, []);

  const executeBulkSave = useCallback(
    async (slidesToSave: Slide[], epoch: number) => {
      if (!presentationId) return;
      if (activeAbortRef.current) {
        activeAbortRef.current.abort();
      }
      const controller = new AbortController();
      activeAbortRef.current = controller;
      setSaveStatus('saving');
      setSaveError(null);

      try {
        const payload = slidesToSave.map((s) => ({
          id: s.id,
          title: s.title,
          bullets: s.bullets,
          notes: s.notes,
          seconds: s.seconds,
          presenter: s.presenter || '',
        }));
        const res = await api.bulkReplaceSlides(presentationId, payload, controller.signal);
        if (epoch !== saveEpochRef.current) {
          // A newer write already superseded this one
          return;
        }
        // Sync server-assigned IDs/sequences while preserving any exact local state
        setSlides(res.slides);
        latestSlidesRef.current = res.slides;
        setSaveStatus('saved');
        setHasPendingChanges(false);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        if (epoch !== saveEpochRef.current) return;

        setSaveStatus('error');
        if (err instanceof ApiError) {
          setSaveError(err.message);
          onGlobalApiError(err);
        } else {
          setSaveError('Failed to save changes.');
        }
      }
    },
    [presentationId, onGlobalApiError]
  );

  const scheduleAutosave = useCallback(
    (nextSlides: Slide[]) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (activeAbortRef.current) activeAbortRef.current.abort();
      saveEpochRef.current += 1;
      const myEpoch = saveEpochRef.current;
      setHasPendingChanges(true);
      setSaveStatus('saving');
      setSaveError(null);

      debounceTimerRef.current = setTimeout(() => {
        void executeBulkSave(nextSlides, myEpoch);
      }, 550);
    },
    [executeBulkSave]
  );

  const retrySave = useCallback(() => {
    saveEpochRef.current += 1;
    const myEpoch = saveEpochRef.current;
    void executeBulkSave(latestSlidesRef.current, myEpoch);
  }, [executeBulkSave]);

  const flushPendingSave = useCallback(async () => {
    if (!hasPendingChanges || !presentationId) return;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    saveEpochRef.current += 1;
    await executeBulkSave(latestSlidesRef.current, saveEpochRef.current);
  }, [hasPendingChanges, presentationId, executeBulkSave]);

  const applyEdit = useCallback(
    (updater: (prev: Slide[]) => Slide[], recordHistory = true) => {
      setSlides((prev) => {
        const nextRaw = updater(prev);
        const next = nextRaw.map((s, idx) => ({ ...s, sequence: idx + 1 }));
        if (recordHistory) {
          setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
          setFuture([]);
        }
        latestSlidesRef.current = next;
        scheduleAutosave(next);
        return next;
      });
    },
    [scheduleAutosave]
  );

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      const nextPast = prevPast.slice(0, -1);
      setFuture((f) => [latestSlidesRef.current, ...f].slice(0, MAX_HISTORY));
      setSlides(previous);
      latestSlidesRef.current = previous;
      scheduleAutosave(previous);
      return nextPast;
    });
  }, [scheduleAutosave]);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const nextState = prevFuture[0];
      const remaining = prevFuture.slice(1);
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), latestSlidesRef.current]);
      setSlides(nextState);
      latestSlidesRef.current = nextState;
      scheduleAutosave(nextState);
      return remaining;
    });
  }, [scheduleAutosave]);

  /**
   * Optimistic reorder: updates UI immediately, calls dedicated reorder endpoint if all slides have DB IDs,
   * otherwise uses the bulk save queue. Rolls back on server rejection.
   */
  const reorderOptimistic = useCallback(
    async (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
      const snapshot = latestSlidesRef.current;
      if (fromIndex >= snapshot.length || toIndex >= snapshot.length) return;

      const updated = [...snapshot];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      const renumbered = updated.map((s, idx) => ({ ...s, sequence: idx + 1 }));

      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), snapshot]);
      setFuture([]);
      setSlides(renumbered);
      latestSlidesRef.current = renumbered;

      const allHaveIds = renumbered.every((s) => typeof s.id === 'number' && s.id > 0);
      if (allHaveIds && presentationId && !hasPendingChanges) {
        setSaveStatus('saving');
        setSaveError(null);
        try {
          const orderedIds = renumbered.map((s) => s.id!);
          const res = await api.reorderSlides(presentationId, orderedIds);
          setSlides(res.slides);
          latestSlidesRef.current = res.slides;
          setSaveStatus('saved');
          setHasPendingChanges(false);
        } catch (err) {
          // Rollback to previous snapshot on server failure
          setSlides(snapshot);
          latestSlidesRef.current = snapshot;
          setSaveStatus('error');
          if (err instanceof ApiError) {
            setSaveError(err.message);
            onGlobalApiError(err);
          } else {
            setSaveError('Reorder failed and was rolled back.');
          }
        }
      } else {
        scheduleAutosave(renumbered);
      }
    },
    [presentationId, hasPendingChanges, scheduleAutosave, onGlobalApiError]
  );

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (hasPendingChanges || saveStatus === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasPendingChanges, saveStatus]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (activeAbortRef.current) activeAbortRef.current.abort();
    };
  }, []);

  return {
    slides,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    saveStatus,
    saveError,
    hasPendingChanges,
    resetFromServer,
    applyEdit,
    undo,
    redo,
    reorderOptimistic,
    retrySave,
    flushPendingSave,
    recordServerReplacement: (nextSlides: Slide[]) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (activeAbortRef.current) activeAbortRef.current.abort();
      setPast((h) => [...h.slice(-(MAX_HISTORY - 1)), latestSlidesRef.current]);
      setFuture([]);
      setSlides(nextSlides);
      latestSlidesRef.current = nextSlides;
      setSaveStatus('saved');
      setSaveError(null);
      setHasPendingChanges(false);
    },
  };
}
