import React, { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FilePlus2,
  GripVertical,
  Plus,
  Redo2,
  RefreshCw,
  Scissors,
  Sparkles,
  SplitSquareVertical,
  Trash2,
  Undo2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type { Presentation, Slide, SuggestResponse } from '../../shared/types.ts';
import {
  computeTimeSummary,
  computeTimeline,
  formatMmSs,
  parsePastedOutline,
} from '../../shared/timeUtils.ts';
import { getMaxSlides } from '../../shared/validation.ts';
import { api, ApiError } from '../api.ts';
import type { SaveStatus } from '../hooks/useSlideWorkspace.ts';
import { EmptyStateIllustration, PlannerMascot } from '../components/Illustrations.tsx';

interface OutlinePageProps {
  presentation: Presentation;
  slides: Slide[];
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  saveError: string | null;
  animationsEnabled: boolean;
  onApplyEdit: (updater: (prev: Slide[]) => Slide[]) => void;
  onUndo: () => void;
  onRedo: () => void;
  onReorderOptimistic: (fromIndex: number, toIndex: number) => void;
  onRecordServerReplacement: (slides: Slide[]) => void;
  onRetrySave: () => void;
  onPresentationUpdated: (pres: Presentation) => void;
  onGlobalApiError: (err: ApiError) => void;
  onGoToNotes: () => void;
}

const SEGMENT_COLORS = [
  'var(--accent-outline-border)',
  'var(--accent-setup-border)',
  'var(--accent-notes-border)',
  'var(--accent-export-border)',
];

export function OutlinePage({
  presentation,
  slides,
  canUndo,
  canRedo,
  saveStatus,
  saveError,
  animationsEnabled,
  onApplyEdit,
  onUndo,
  onRedo,
  onReorderOptimistic,
  onRecordServerReplacement,
  onRetrySave,
  onPresentationUpdated,
  onGlobalApiError,
  onGoToNotes,
}: OutlinePageProps) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [confirmDeleteSlideIdx, setConfirmDeleteSlideIdx] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [autofixing, setAutofixing] = useState(false);

  // Paste & Split Modal
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');

  // Suggest Outline Modal
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestPreview, setSuggestPreview] = useState<SuggestResponse | null>(null);
  const [confirmOverwriteSuggest, setConfirmOverwriteSuggest] = useState(false);

  const summary = useMemo(
    () => computeTimeSummary(slides, presentation.duration_minutes),
    [slides, presentation.duration_minutes]
  );
  const timeline = useMemo(() => computeTimeline(slides), [slides]);
  const maxSlides = getMaxSlides(presentation.duration_minutes);

  // Celebrate with confetti ONLY when transitioning into "exact" fit with slides > 0
  const prevStatusRef = useRef(summary.status);
  useEffect(() => {
    if (
      prevStatusRef.current !== 'exact' &&
      summary.status === 'exact' &&
      slides.length > 0 &&
      animationsEnabled
    ) {
      try {
        confetti({
          particleCount: 55,
          spread: 65,
          origin: { y: 0.65 },
        });
      } catch {
        // ignore headless canvas errors
      }
    }
    prevStatusRef.current = summary.status;
  }, [summary.status, slides.length, animationsEnabled]);

  // Keyboard Undo / Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isTextInput) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          if (canRedo) {
            e.preventDefault();
            onRedo();
          }
        } else if (canUndo) {
          e.preventDefault();
          onUndo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && canRedo) {
        e.preventDefault();
        onRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, canRedo, onUndo, onRedo]);

  // Per-presenter summary
  const presenterStats = useMemo(() => {
    const map = new Map<string, { count: number; seconds: number }>();
    for (const s of slides) {
      const name = (s.presenter || '').trim();
      if (!name) continue;
      const cur = map.get(name) || { count: 0, seconds: 0 };
      map.set(name, { count: cur.count + 1, seconds: cur.seconds + s.seconds });
    }
    return Array.from(map.entries());
  }, [slides]);

  const parsedPaste = useMemo(
    () => parsePastedOutline(pasteRawText, presentation.duration_minutes),
    [pasteRawText, presentation.duration_minutes]
  );

  const handleAddSlide = () => {
    setActionError(null);
    if (slides.length >= maxSlides) {
      setActionError(
        `Maximum slide limit reached (${maxSlides} slides for a ${presentation.duration_minutes}-minute presentation).`
      );
      return;
    }
    const remaining = Math.max(30, summary.budgetSeconds - summary.totalSeconds);
    const defaultSecs = Math.min(120, Math.max(5, remaining));
    onApplyEdit((prev) => [
      ...prev,
      {
        sequence: prev.length + 1,
        title: `Slide ${prev.length + 1}`,
        bullets: ['Key talking point'],
        notes: '',
        seconds: defaultSecs,
        presenter: '',
      },
    ]);
  };

  const handleDuplicateSlide = (idx: number) => {
    setActionError(null);
    if (slides.length >= maxSlides) {
      setActionError(
        `Cannot duplicate: ${presentation.duration_minutes}-minute plan allows at most ${maxSlides} slides.`
      );
      return;
    }
    onApplyEdit((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const copy: Slide = {
        ...target,
        id: undefined,
        title: `${target.title} (Copy)`.slice(0, 120),
        bullets: [...target.bullets],
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const handleDeleteSlide = (idx: number) => {
    setConfirmDeleteSlideIdx(null);
    onApplyEdit((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAutofix = async (mode: 'trim' | 'distribute') => {
    setActionError(null);
    setAutofixing(true);
    try {
      // Ensure local edits are flushed before server autofix if needed
      if (slides.length * 5 > summary.budgetSeconds) {
        setActionError(
          `Cannot fit ${slides.length} slides into ${presentation.duration_minutes} minute(s) (max ${Math.floor(summary.budgetSeconds / 5)} slides at 5s minimum each).`
        );
        return;
      }
      // Send current slides first so autofix operates on latest state
      await api.bulkReplaceSlides(
        presentation.id,
        slides.map((s) => ({
          id: s.id,
          title: s.title,
          bullets: s.bullets,
          notes: s.notes,
          seconds: s.seconds,
          presenter: s.presenter || '',
        }))
      );
      const res = await api.autofixSlides(presentation.id, mode);
      onRecordServerReplacement(res.slides);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setActionError(err.message);
      } else {
        setActionError('Could not auto-adjust slide timings.');
      }
    } finally {
      setAutofixing(false);
    }
  };

  const handleIncreaseDuration = async () => {
    setActionError(null);
    const neededMinutes = Math.ceil(summary.totalSeconds / 60);
    if (neededMinutes > 240) {
      setActionError(
        `Total planned time (${formatMmSs(summary.totalSeconds)}) exceeds the 240-minute maximum.`
      );
      return;
    }
    const targetMinutes = Math.max(1, Math.min(240, neededMinutes));
    setAutofixing(true);
    try {
      const res = await api.updatePresentation(presentation.id, {
        topic: presentation.topic,
        audience: presentation.audience,
        duration_minutes: targetMinutes,
      });
      onPresentationUpdated(res.presentation);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setActionError(err.message);
      }
    } finally {
      setAutofixing(false);
    }
  };

  const handleRequestSuggest = async () => {
    setActionError(null);
    setSuggestLoading(true);
    setConfirmOverwriteSuggest(false);
    try {
      const res = await api.suggestOutline(presentation.id);
      setSuggestPreview(res);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setActionError(err.message);
      } else {
        setActionError('Failed to generate outline suggestion.');
      }
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleAcceptSuggestion = async () => {
    if (!suggestPreview) return;
    if (slides.length > 0 && !confirmOverwriteSuggest) {
      setConfirmOverwriteSuggest(true);
      return;
    }

    setSuggestLoading(true);
    try {
      const payload = suggestPreview.slides.map((s) => ({
        title: s.title,
        bullets: s.bullets,
        notes: s.notes,
        seconds: s.seconds,
        presenter: '',
      }));
      const res = await api.bulkReplaceSlides(presentation.id, payload);
      onRecordServerReplacement(res.slides);
      setSuggestPreview(null);
      setConfirmOverwriteSuggest(false);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setActionError(err.message);
      }
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleApplyPaste = (mode: 'replace' | 'append') => {
    if (parsedPaste.slides.length === 0) return;
    setActionError(null);
    onApplyEdit((prev) => {
      const base = mode === 'replace' ? [] : prev;
      const room = Math.max(0, maxSlides - base.length);
      const toAdd = parsedPaste.slides.slice(0, room).map((s, i) => ({
        sequence: base.length + i + 1,
        title: s.title,
        bullets: s.bullets,
        notes: s.notes,
        seconds: s.seconds,
        presenter: s.presenter,
      }));
      if (parsedPaste.slides.length > room) {
        setActionError(
          `Added ${room} slides; remaining slides exceeded the ${maxSlides}-slide limit.`
        );
      }
      return [...base, ...toAdd];
    });
    setPasteRawText('');
    setPasteOpen(false);
  };

  const budgetPercent =
    summary.budgetSeconds > 0
      ? Math.min(100, Math.round((summary.totalSeconds / summary.budgetSeconds) * 100))
      : 0;

  let mascotMood: 'happy' | 'calm' | 'worried' | 'celebrate' = 'calm';
  let mascotMessage = `You have ${formatMmSs(Math.abs(summary.diffSeconds))} remaining in your budget.`;
  if (slides.length === 0) {
    mascotMood = 'calm';
    mascotMessage = 'Add slides manually, paste notes, or try Suggest Outline to get started!';
  } else if (summary.status === 'exact') {
    mascotMood = 'celebrate';
    mascotMessage = 'Spot on! Your outline fits your target duration to the exact second.';
  } else if (summary.status === 'over') {
    mascotMood = 'worried';
    mascotMessage = `Heads up: you are over by ${formatMmSs(summary.diffSeconds)}. Trim proportionally or increase duration.`;
  }

  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6"
      style={
        {
          '--page-accent': 'var(--accent-outline)',
          '--page-accent-border': 'var(--accent-outline-border)',
          '--page-accent-text': 'var(--accent-outline-text)',
          '--page-accent-soft': 'var(--accent-outline-soft)',
        } as React.CSSProperties
      }
    >
      {/* Header + Autosave status */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold mb-1" style={{ color: 'var(--page-accent-text)' }}>
            Step 2 of 4 · Outline Editor
          </p>
          <h1
            className="text-2xl sm:text-3xl font-bold break-words text-balance"
            style={{ color: 'var(--text-primary)' }}
          >
            {presentation.topic}
          </h1>
          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            <span>Audience: {presentation.audience}</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">Target: {presentation.duration_minutes} min ({formatMmSs(summary.budgetSeconds)})</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{slides.length} / {maxSlides} slides</span>
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {/* Save status indicator */}
          <div className="text-xs font-semibold flex items-center gap-1.5" aria-live="polite">
            {saveStatus === 'saving' && (
              <span style={{ color: 'var(--text-secondary)' }}>Saving...</span>
            )}
            {saveStatus === 'saved' && (
              <span className="flex items-center gap-1" style={{ color: 'var(--semantic-success-text)' }}>
                <Check className="h-3.5 w-3.5" />
                <span>Saved</span>
              </span>
            )}
            {saveStatus === 'error' && (
              <button
                type="button"
                onClick={onRetrySave}
                className="flex items-center gap-1 underline font-bold"
                style={{ color: 'var(--semantic-error-text)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Failed - retry</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onGoToNotes}
            className="interactive-btn flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--page-accent)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--accent-on-btn)',
            }}
          >
            <span>Next: Speaker Notes</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Time-Budget Card + Mascot + Fix Actions */}
      <section aria-label="Time budget monitor" className="surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <PlannerMascot mood={mascotMood} message={mascotMessage} />

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Planned
              </span>
              <span className="text-xl font-bold font-mono-nums" style={{ color: 'var(--text-primary)' }}>
                {formatMmSs(summary.totalSeconds)}
              </span>
            </div>
            <div>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Target
              </span>
              <span className="text-xl font-bold font-mono-nums" style={{ color: 'var(--text-primary)' }}>
                {formatMmSs(summary.budgetSeconds)}
              </span>
            </div>
            <div>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Status
              </span>
              <span
                className="text-base font-bold font-mono-nums"
                data-testid="time-budget-status"
                style={{
                  color:
                    summary.status === 'over'
                      ? 'var(--semantic-error-text)'
                      : summary.status === 'under'
                        ? 'var(--semantic-warning-text)'
                        : 'var(--semantic-success-text)',
                }}
              >
                {summary.status === 'over'
                  ? `Over by ${formatMmSs(summary.diffSeconds)}`
                  : summary.status === 'under'
                    ? `Under by ${formatMmSs(Math.abs(summary.diffSeconds))}`
                    : 'Exact fit'}
              </span>
            </div>
          </div>
        </div>

        {/* Animated Budget Progress Bar */}
        <div
          className="h-3 w-full overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
          role="progressbar"
          aria-valuenow={summary.totalSeconds}
          aria-valuemin={0}
          aria-valuemax={summary.budgetSeconds}
          aria-label="Planned time vs presentation duration"
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${summary.status === 'over' ? 100 : budgetPercent}%`,
              backgroundColor:
                summary.status === 'over'
                  ? 'var(--semantic-error-text)'
                  : summary.status === 'exact'
                    ? 'var(--semantic-success-text)'
                    : 'var(--page-accent-border)',
            }}
          />
        </div>

        {/* Visual Seconds Timeline Strip */}
        {slides.length > 0 && summary.totalSeconds > 0 && (
          <div>
            <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Slide time distribution ({slides.length} segments)
            </p>
            <div className="flex h-3 w-full overflow-hidden rounded-lg gap-0.5">
              {timeline.map((s, idx) => (
                <div
                  key={`${s.sequence}-${idx}`}
                  title={`${s.sequence}. ${s.title} (${formatMmSs(s.seconds)})`}
                  style={{
                    width: `${(s.seconds / summary.totalSeconds) * 100}%`,
                    backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
                    minWidth: '4px',
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Time-Fix Actions when Over or Under */}
        {slides.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={autofixing}
              onClick={() => handleAutofix('distribute')}
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
              style={{
                backgroundColor: 'var(--page-accent-soft)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--page-accent-text)',
              }}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Auto-distribute time</span>
            </button>

            {summary.status === 'over' && (
              <>
                <button
                  type="button"
                  disabled={autofixing}
                  onClick={() => handleAutofix('trim')}
                  className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--semantic-error-bg)',
                    borderColor: 'transparent',
                    color: 'var(--semantic-error-text)',
                  }}
                >
                  <Scissors className="h-3.5 w-3.5" />
                  <span>Trim proportionally</span>
                </button>
                <button
                  type="button"
                  disabled={autofixing}
                  onClick={handleIncreaseDuration}
                  className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    Increase duration to {Math.min(240, Math.ceil(summary.totalSeconds / 60))} min
                  </span>
                </button>
              </>
            )}
          </div>
        )}
      </section>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddSlide}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--page-accent)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--accent-on-btn)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add slide</span>
          </button>

          <button
            type="button"
            disabled={suggestLoading}
            onClick={handleRequestSuggest}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold whitespace-nowrap disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--page-accent-text)',
            }}
          >
            <Sparkles className="h-4 w-4" />
            <span>{suggestLoading ? 'Generating outline...' : 'Suggest Outline'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPasteOpen(true)}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <SplitSquareVertical className="h-4 w-4" />
            <span>Paste &amp; split</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo last outline change"
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Undo2 className="h-4 w-4" />
            <span>Undo</span>
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo outline change"
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Redo2 className="h-4 w-4" />
            <span>Redo</span>
          </button>
        </div>
      </div>

      {(actionError || saveError) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor: 'var(--semantic-error-bg)',
            color: 'var(--semantic-error-text)',
          }}
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError || saveError}</span>
          </span>
          <button type="button" onClick={() => setActionError(null)} className="p-1" aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Per-Presenter Summary when presenters are set */}
      {presenterStats.length > 0 && (
        <section aria-label="Per-presenter time summary" className="surface-card p-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <span className="flex items-center gap-1.5 font-bold" style={{ color: 'var(--text-primary)' }}>
              <Users className="h-4 w-4" style={{ color: 'var(--page-accent-text)' }} />
              <span>Team presenter split:</span>
            </span>
            {presenterStats.map(([name, info]) => (
              <span key={name} className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>{name}</strong>: {info.count} slides ·{' '}
                <span className="font-mono-nums">{formatMmSs(info.seconds)}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* Slides List */}
      {slides.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <EmptyStateIllustration />
          <h2 className="mt-4 text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
            Your outline is empty
          </h2>
          <p className="mt-1 text-sm max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
            Add your first slide, paste an existing outline to split automatically, or click
            Suggest Outline for a structured draft.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleAddSlide}
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold"
              style={{
                backgroundColor: 'var(--page-accent)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--accent-on-btn)',
              }}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Add first slide</span>
            </button>
            <button
              type="button"
              onClick={handleRequestSuggest}
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Sparkles className="h-4 w-4" />
              <span>Suggest Outline</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4" data-testid="slides-list">
          {timeline.map((slide, idx) => (
            <article
              key={`${slide.id ?? 'draft'}-${idx}`}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverIndex !== idx) setDragOverIndex(idx);
              }}
              onDragLeave={() => {
                if (dragOverIndex === idx) setDragOverIndex(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  onReorderOptimistic(dragIndex, idx);
                }
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              className="surface-card p-5 transition-transform"
              style={{
                borderColor:
                  dragOverIndex === idx ? 'var(--page-accent-border)' : 'var(--border-subtle)',
                opacity: dragIndex === idx ? 0.65 : 1,
              }}
            >
              {/* Slide Header Row */}
              <div className="flex flex-wrap items-start gap-3">
                <div className="flex items-center gap-1.5 pt-1.5 shrink-0">
                  <span
                    className="cursor-grab p-1 rounded-md"
                    title="Drag to reorder"
                    aria-hidden="true"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <GripVertical className="h-4 w-4" />
                  </span>
                  <span
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold font-mono-nums"
                    style={{
                      backgroundColor: 'var(--page-accent-soft)',
                      color: 'var(--page-accent-text)',
                    }}
                  >
                    {idx + 1}
                  </span>
                </div>

                {/* Title + Time Slot */}
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center">
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`slide-title-${idx}`} className="sr-only">
                        Slide {idx + 1} title
                      </label>
                      <input
                        id={`slide-title-${idx}`}
                        type="text"
                        value={slide.title}
                        maxLength={120}
                        onChange={(e) => {
                          const val = e.target.value;
                          onApplyEdit((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                          );
                        }}
                        placeholder="Slide title"
                        className="w-full rounded-xl border px-3 py-2 text-base font-bold focus:outline-none focus-visible:ring-2"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>

                    {/* Seconds Control */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="text-xs font-mono-nums" style={{ color: 'var(--text-secondary)' }}>
                        {slide.start}–{slide.end}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, seconds: Math.max(5, item.seconds - 15) }
                                  : item
                              )
                            )
                          }
                          aria-label={`Decrease slide ${idx + 1} time by 15 seconds`}
                          className="rounded-lg border px-2 py-1.5 text-xs font-bold font-mono-nums"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          -15s
                        </button>
                        <label htmlFor={`slide-seconds-${idx}`} className="sr-only">
                          Slide {idx + 1} seconds
                        </label>
                        <input
                          id={`slide-seconds-${idx}`}
                          type="number"
                          min={5}
                          max={14400}
                          value={slide.seconds}
                          onChange={(e) => {
                            const parsed = parseInt(e.target.value, 10);
                            const nextVal = Number.isFinite(parsed) ? Math.max(5, parsed) : 5;
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, seconds: nextVal } : item
                              )
                            );
                          }}
                          className="w-20 rounded-lg border px-2 py-1.5 text-center text-sm font-bold font-mono-nums"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, seconds: item.seconds + 15 } : item
                              )
                            )
                          }
                          aria-label={`Increase slide ${idx + 1} time by 15 seconds`}
                          className="rounded-lg border px-2 py-1.5 text-xs font-bold font-mono-nums"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          +15s
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Bullets Editor */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Key bullets ({slide.bullets.length}/12)
                      </span>
                      {slide.bullets.length < 12 && (
                        <button
                          type="button"
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, bullets: [...item.bullets, 'New point'] }
                                  : item
                              )
                            )
                          }
                          className="text-xs font-bold hover:underline"
                          style={{ color: 'var(--page-accent-text)' }}
                        >
                          + Add bullet
                        </button>
                      )}
                    </div>

                    {slide.bullets.map((bullet, bIdx) => (
                      <div key={bIdx} className="flex items-center gap-2">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                          •
                        </span>
                        <label htmlFor={`slide-${idx}-bullet-${bIdx}`} className="sr-only">
                          Slide {idx + 1} bullet {bIdx + 1}
                        </label>
                        <input
                          id={`slide-${idx}-bullet-${bIdx}`}
                          type="text"
                          value={bullet}
                          maxLength={200}
                          onChange={(e) => {
                            const val = e.target.value;
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      bullets: item.bullets.map((b, bi) =>
                                        bi === bIdx ? val : b
                                      ),
                                    }
                                  : item
                              )
                            );
                          }}
                          className="min-w-0 flex-1 rounded-lg border px-3 py-1.5 text-sm"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                        <button
                          type="button"
                          disabled={bIdx === 0}
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) => {
                                if (i !== idx || bIdx === 0) return item;
                                const nextB = [...item.bullets];
                                [nextB[bIdx - 1], nextB[bIdx]] = [nextB[bIdx], nextB[bIdx - 1]];
                                return { ...item, bullets: nextB };
                              })
                            )
                          }
                          aria-label={`Move bullet ${bIdx + 1} up on slide ${idx + 1}`}
                          className="rounded-lg p-1.5 disabled:opacity-30"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={bIdx === slide.bullets.length - 1}
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) => {
                                if (i !== idx || bIdx >= item.bullets.length - 1) return item;
                                const nextB = [...item.bullets];
                                [nextB[bIdx], nextB[bIdx + 1]] = [nextB[bIdx + 1], nextB[bIdx]];
                                return { ...item, bullets: nextB };
                              })
                            )
                          }
                          aria-label={`Move bullet ${bIdx + 1} down on slide ${idx + 1}`}
                          className="rounded-lg p-1.5 disabled:opacity-30"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onApplyEdit((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      bullets: item.bullets.filter((_, bi) => bi !== bIdx),
                                    }
                                  : item
                              )
                            )
                          }
                          aria-label={`Remove bullet ${bIdx + 1} on slide ${idx + 1}`}
                          className="rounded-lg p-1.5"
                          style={{ color: 'var(--semantic-error-text)' }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Presenter + Slide Actions Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center gap-2">
                      <label htmlFor={`slide-presenter-${idx}`} className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Presenter:
                      </label>
                      <input
                        id={`slide-presenter-${idx}`}
                        type="text"
                        value={slide.presenter}
                        maxLength={60}
                        placeholder="Optional"
                        onChange={(e) => {
                          const val = e.target.value;
                          onApplyEdit((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, presenter: val } : item))
                          );
                        }}
                        className="w-36 rounded-lg border px-2.5 py-1 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onReorderOptimistic(idx, idx - 1)}
                        aria-label={`Move slide ${idx + 1} up`}
                        className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-35"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <ArrowUp className="h-3.5 w-3.5 inline mr-1" />
                        Up
                      </button>
                      <button
                        type="button"
                        disabled={idx === slides.length - 1}
                        onClick={() => onReorderOptimistic(idx, idx + 1)}
                        aria-label={`Move slide ${idx + 1} down`}
                        className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-35"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <ArrowDown className="h-3.5 w-3.5 inline mr-1" />
                        Down
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateSlide(idx)}
                        aria-label={`Duplicate slide ${idx + 1}`}
                        className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Copy className="h-3.5 w-3.5 inline mr-1" />
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSlideIdx(idx)}
                        aria-label={`Delete slide ${idx + 1}`}
                        className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: 'var(--semantic-error-bg)',
                          color: 'var(--semantic-error-text)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 inline mr-1" />
                        Delete
                      </button>
                    </div>
                  </div>

                  {confirmDeleteSlideIdx === idx && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl p-3 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--semantic-error-bg)',
                        color: 'var(--semantic-error-text)',
                      }}
                    >
                      <span>Remove slide &ldquo;{slide.title}&rdquo;? (You can still Undo.)</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlideIdx(null)}
                          className="rounded-lg border px-2.5 py-1"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSlide(idx)}
                          className="rounded-lg px-2.5 py-1 font-bold"
                          style={{
                            backgroundColor: 'var(--semantic-error-text)',
                            color: 'var(--bg-surface)',
                          }}
                        >
                          Confirm delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Paste & Split Modal */}
      {pasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(35, 39, 63, 0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="paste-split-title"
        >
          <div className="surface-card w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto space-y-4 animate-card-enter">
            <div className="flex items-center justify-between">
              <h2 id="paste-split-title" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                Paste &amp; split into slides
              </h2>
              <button type="button" onClick={() => setPasteOpen(false)} aria-label="Close paste modal">
                <X className="h-5 w-5" style={{ color: 'var(--text-secondary)' }} />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Supports Markdown headings (<code># Title</code>), numbered lines (<code>1. Title</code>),
              ALL-CAPS headers ending with <code>:</code>, bullet points (<code>-</code>, <code>*</code>),
              or blank-line-separated paragraphs.
            </p>

            <textarea
              rows={7}
              value={pasteRawText}
              onChange={(e) => setPasteRawText(e.target.value)}
              placeholder={`# Opening Hook\n- Share surprising stat\n- State goal\n\n# Key Findings\n- Finding 1\n- Finding 2`}
              className="w-full rounded-xl border p-3 text-sm font-mono-nums"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />

            {parsedPaste.truncatedNotice && (
              <p className="text-xs font-semibold" style={{ color: 'var(--semantic-warning-text)' }}>
                {parsedPaste.truncatedNotice}
              </p>
            )}

            {parsedPaste.slides.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Preview ({parsedPaste.slides.length} slides · {formatMmSs(parsedPaste.slides[0].seconds)} each):
                </p>
                <div className="max-h-44 overflow-y-auto space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  {parsedPaste.slides.map((s, idx) => (
                    <div key={idx} className="text-xs">
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {idx + 1}. {s.title} ({formatMmSs(s.seconds)})
                      </p>
                      {s.bullets.length > 0 && (
                        <p className="pl-3" style={{ color: 'var(--text-secondary)' }}>
                          {s.bullets.join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-xl border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={parsedPaste.slides.length === 0}
                onClick={() => handleApplyPaste('append')}
                className="rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                Append slides
              </button>
              <button
                type="button"
                disabled={parsedPaste.slides.length === 0}
                onClick={() => handleApplyPaste('replace')}
                className="interactive-btn rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--page-accent)',
                  borderColor: 'var(--page-accent-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                Replace outline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suggest Outline Preview Modal */}
      {suggestPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(35, 39, 63, 0.55)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="suggest-modal-title"
        >
          <div className="surface-card w-full max-w-3xl p-6 max-h-[90vh] overflow-y-auto space-y-4 animate-card-enter">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="suggest-modal-title" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                  Suggested Outline Preview
                </h2>
                <p
                  data-testid="ai-source-badge"
                  className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold"
                  style={{
                    color:
                      suggestPreview.source === 'gemini'
                        ? 'var(--semantic-success-text)'
                        : 'var(--semantic-warning-text)',
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {suggestPreview.source === 'gemini'
                      ? 'Live AI (Gemini)'
                      : 'Mock suggestion - not from a live AI'}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSuggestPreview(null);
                  setConfirmOverwriteSuggest(false);
                }}
                aria-label="Close suggestion preview"
              >
                <X className="h-5 w-5" style={{ color: 'var(--text-secondary)' }} />
              </button>
            </div>

            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Nothing has been saved yet. Edit any slide below before accepting, or discard to keep your current outline.
            </p>

            <div className="space-y-3">
              {suggestPreview.slides.map((s, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border p-4 space-y-2"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold font-mono-nums" style={{ color: 'var(--page-accent-text)' }}>
                      #{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={s.title}
                      maxLength={120}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSuggestPreview((prev) =>
                          prev
                            ? {
                                ...prev,
                                slides: prev.slides.map((item, i) =>
                                  i === idx ? { ...item, title: val } : item
                                ),
                              }
                            : null
                        );
                      }}
                      className="flex-1 rounded-lg border px-2.5 py-1.5 text-sm font-bold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <span className="text-xs font-mono-nums font-bold" style={{ color: 'var(--text-secondary)' }}>
                      {formatMmSs(s.seconds)}
                    </span>
                  </div>
                  <ul className="pl-5 list-disc text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
                    {s.bullets.map((b, bi) => (
                      <li key={bi}>{b}</li>
                    ))}
                  </ul>
                  {s.notes && (
                    <p className="text-xs italic" style={{ color: 'var(--text-secondary)' }}>
                      Notes: {s.notes}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {confirmOverwriteSuggest && (
              <div
                className="rounded-xl p-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--semantic-warning-bg)',
                  color: 'var(--semantic-warning-text)',
                }}
              >
                This will replace your {slides.length} existing slides. Click &ldquo;Confirm replace&rdquo; to proceed.
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSuggestPreview(null);
                  setConfirmOverwriteSuggest(false);
                }}
                className="rounded-xl border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Discard
              </button>
              <button
                type="button"
                disabled={suggestLoading}
                onClick={handleAcceptSuggestion}
                className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--page-accent)',
                  borderColor: 'var(--page-accent-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{confirmOverwriteSuggest ? 'Confirm replace' : 'Accept outline'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
