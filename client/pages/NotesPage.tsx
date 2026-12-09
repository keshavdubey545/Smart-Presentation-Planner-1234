import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Timer,
} from 'lucide-react';
import type { Presentation, Slide } from '../../shared/types.ts';
import {
  computeSpeakingEstimate,
  computeTimeline,
  formatMmSs,
  formatSignedMmSs,
} from '../../shared/timeUtils.ts';
import type { SaveStatus } from '../hooks/useSlideWorkspace.ts';

interface NotesPageProps {
  presentation: Presentation;
  slides: Slide[];
  saveStatus: SaveStatus;
  onApplyEdit: (updater: (prev: Slide[]) => Slide[]) => void;
  onGoToExport: () => void;
  onGoToOutline: () => void;
}

export function NotesPage({
  presentation,
  slides,
  saveStatus,
  onApplyEdit,
  onGoToExport,
  onGoToOutline,
}: NotesPageProps) {
  const [mode, setMode] = useState<'notes' | 'rehearsal'>('notes');
  const timeline = useMemo(() => computeTimeline(slides), [slides]);

  // Rehearsal Mode State
  const [rehearsalIdx, setRehearsalIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [slideRemaining, setSlideRemaining] = useState<number>(() => slides[0]?.seconds ?? 0);
  const [totalElapsed, setTotalElapsed] = useState(0);
  const [slideActuals, setSlideActuals] = useState<number[]>([]);
  const [finished, setFinished] = useState(false);

  // Sync initial slideRemaining when slides change while not running
  useEffect(() => {
    if (!running && !finished && totalElapsed === 0) {
      setRehearsalIdx(0);
      setSlideRemaining(slides[0]?.seconds ?? 0);
      setSlideActuals(slides.map(() => 0));
    }
  }, [slides, running, finished, totalElapsed]);

  useEffect(() => {
    if (!running || finished || slides.length === 0) return;

    const timer = setInterval(() => {
      setTotalElapsed((t) => t + 1);
      setSlideActuals((prev) => {
        const next = [...prev];
        next[rehearsalIdx] = (next[rehearsalIdx] ?? 0) + 1;
        return next;
      });
      setSlideRemaining((rem) => {
        if (rem <= 1) {
          // Advance automatically to next slide at 0, or finish after last slide
          if (rehearsalIdx < slides.length - 1) {
            const nextIdx = rehearsalIdx + 1;
            setRehearsalIdx(nextIdx);
            return slides[nextIdx].seconds;
          } else {
            setRunning(false);
            setFinished(true);
            return 0;
          }
        }
        return rem - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [running, finished, rehearsalIdx, slides]);

  const restartRehearsal = () => {
    setRunning(false);
    setFinished(false);
    setRehearsalIdx(0);
    setSlideRemaining(slides[0]?.seconds ?? 0);
    setTotalElapsed(0);
    setSlideActuals(slides.map(() => 0));
  };

  const skipToSlide = (targetIdx: number) => {
    if (targetIdx < 0) return;
    if (targetIdx >= slides.length) {
      setRunning(false);
      setFinished(true);
      setSlideRemaining(0);
      return;
    }
    setFinished(false);
    setRehearsalIdx(targetIdx);
    setSlideRemaining(slides[targetIdx].seconds);
  };

  const currentSlide = slides[rehearsalIdx];
  const plannedBeforeCurrent = slides
    .slice(0, rehearsalIdx)
    .reduce((sum, s) => sum + s.seconds, 0);
  const currentElapsedOnSlide = currentSlide
    ? Math.max(0, currentSlide.seconds - slideRemaining)
    : 0;
  const cumulativePlannedNow = plannedBeforeCurrent + currentElapsedOnSlide;
  // Positive variance = behind schedule (took longer than planned); negative = ahead of schedule
  const scheduleDelta = totalElapsed - cumulativePlannedNow;
  const totalPlannedAll = slides.reduce((sum, s) => sum + s.seconds, 0);

  const ringRadius = 70;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringProgress = currentSlide && currentSlide.seconds > 0
    ? Math.max(0, Math.min(1, slideRemaining / currentSlide.seconds))
    : 0;
  const ringOffset = ringCircumference * (1 - ringProgress);

  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6"
      style={
        {
          '--page-accent': 'var(--accent-notes)',
          '--page-accent-border': 'var(--accent-notes-border)',
          '--page-accent-text': 'var(--accent-notes-text)',
          '--page-accent-soft': 'var(--accent-notes-soft)',
        } as React.CSSProperties
      }
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold mb-1" style={{ color: 'var(--page-accent-text)' }}>
            Step 3 of 4 · Speaker Notes &amp; Rehearsal
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-balance" style={{ color: 'var(--text-primary)' }}>
            {presentation.topic}
          </h1>
          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Speaking pace benchmark: 130 words per minute ·{' '}
            <span className="tabular-nums">
              {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved' : 'Auto-synced'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Mode Switcher */}
          <div
            className="flex items-center gap-1 rounded-xl p-1"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setMode('notes')}
              className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap"
              style={
                mode === 'notes'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Mic className="h-3.5 w-3.5" />
              <span>Write &amp; Time Notes</span>
            </button>
            <button
              type="button"
              disabled={slides.length === 0}
              onClick={() => setMode('rehearsal')}
              className="flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-40"
              style={
                mode === 'rehearsal'
                  ? {
                      backgroundColor: 'var(--page-accent)',
                      border: '1px solid var(--page-accent-border)',
                      color: 'var(--accent-on-btn)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Timer className="h-3.5 w-3.5" />
              <span>Rehearsal Mode</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onGoToExport}
            className="interactive-btn flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--page-accent)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--accent-on-btn)',
            }}
          >
            <span>Next: Export Preview</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {slides.length === 0 ? (
        <div className="surface-card p-8 text-center">
          <p className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            No slides to write notes for yet
          </p>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Add slides in the Outline Editor first, then come back to time your speaker notes.
          </p>
          <button
            type="button"
            onClick={onGoToOutline}
            className="interactive-btn mt-4 rounded-xl border px-4 py-2.5 text-sm font-bold"
            style={{
              backgroundColor: 'var(--page-accent)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--accent-on-btn)',
            }}
          >
            Go to Outline Editor
          </button>
        </div>
      ) : mode === 'notes' ? (
        /* WRITE & TIME NOTES */
        <div className="space-y-4">
          {timeline.map((slide, idx) => {
            const { words, estimatedSeconds } = computeSpeakingEstimate(slide.notes);
            const isOverTime = estimatedSeconds > slide.seconds;

            return (
              <article key={`${slide.id ?? 'draft'}-${idx}`} className="surface-card p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                      {slide.sequence}. {slide.title}
                    </h2>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Slot: <span className="font-mono-nums">{slide.start}–{slide.end}</span> · Allotted:{' '}
                      <span className="font-mono-nums font-bold">{formatMmSs(slide.seconds)}</span>
                      {slide.presenter ? ` · Presenter: ${slide.presenter}` : ''}
                    </p>
                  </div>

                  <div className="text-right text-xs font-mono-nums">
                    <span style={{ color: 'var(--text-secondary)' }}>{words} words · Est. speaking: </span>
                    <strong
                      style={{
                        color: isOverTime ? 'var(--semantic-error-text)' : 'var(--semantic-success-text)',
                      }}
                    >
                      {formatMmSs(estimatedSeconds)}
                    </strong>
                  </div>
                </div>

                {slide.bullets.length > 0 && (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Bullets: {slide.bullets.join(' · ')}
                  </p>
                )}

                <div>
                  <label htmlFor={`notes-editor-${idx}`} className="sr-only">
                    Speaker notes for slide {slide.sequence}
                  </label>
                  <textarea
                    id={`notes-editor-${idx}`}
                    rows={4}
                    maxLength={2000}
                    value={slide.notes}
                    onChange={(e) => {
                      const val = e.target.value;
                      onApplyEdit((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, notes: val } : item))
                      );
                    }}
                    placeholder="Write what you plan to say on this slide..."
                    className="w-full rounded-xl border p-3.5 text-sm leading-relaxed focus:outline-none focus-visible:ring-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: isOverTime ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <div className="mt-1 flex items-center justify-between text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>{slide.notes.length}/2000 characters</span>
                    {words > 0 && estimatedSeconds >= 5 && isOverTime && (
                      <button
                        type="button"
                        onClick={() =>
                          onApplyEdit((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, seconds: Math.max(5, estimatedSeconds) } : item
                            )
                          )
                        }
                        className="font-bold underline"
                        style={{ color: 'var(--page-accent-text)' }}
                      >
                        Match slide time to {formatMmSs(estimatedSeconds)}
                      </button>
                    )}
                  </div>
                </div>

                {isOverTime && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--semantic-warning-bg)',
                      color: 'var(--semantic-warning-text)',
                    }}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>
                      Estimated speaking time ({formatMmSs(estimatedSeconds)} at 130 WPM) exceeds
                      allotted slide time ({formatMmSs(slide.seconds)}). Trim notes or increase slide seconds.
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : finished ? (
        /* REHEARSAL COMPLETION SUMMARY */
        <section aria-label="Rehearsal summary" className="surface-card p-6 sm:p-8 space-y-6 animate-card-enter">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-8 w-8 shrink-0" style={{ color: 'var(--semantic-success-text)' }} />
              <div>
                <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  Rehearsal complete!
                </h2>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Planned total: <strong className="font-mono-nums">{formatMmSs(totalPlannedAll)}</strong> · Actual elapsed:{' '}
                  <strong className="font-mono-nums">{formatMmSs(totalElapsed)}</strong> · Variance:{' '}
                  <strong className="font-mono-nums">
                    {formatSignedMmSs(totalElapsed - totalPlannedAll)}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={restartRehearsal}
              className="interactive-btn flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold"
              style={{
                backgroundColor: 'var(--page-accent)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--accent-on-btn)',
              }}
            >
              <RotateCcw className="h-4 w-4" />
              <span>Rehearse again</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th className="py-2 pr-3 font-bold">Slide</th>
                  <th className="py-2 pr-3 font-bold text-right">Planned</th>
                  <th className="py-2 font-bold text-right">Actual</th>
                </tr>
              </thead>
              <tbody>
                {slides.map((s, idx) => (
                  <tr key={idx} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                    <td className="py-2.5 pr-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {s.sequence}. {s.title}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono-nums" style={{ color: 'var(--text-secondary)' }}>
                      {formatMmSs(s.seconds)}
                    </td>
                    <td className="py-2.5 text-right font-mono-nums font-bold" style={{ color: 'var(--text-primary)' }}>
                      {formatMmSs(slideActuals[idx] ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* ACTIVE REHEARSAL MODE */
        <section aria-label="Active rehearsal timer" className="grid gap-6 lg:grid-cols-12">
          {/* Countdown Ring & Controls */}
          <div className="surface-card p-6 lg:col-span-5 flex flex-col items-center text-center space-y-5">
            <p className="text-xs font-bold" style={{ color: 'var(--page-accent-text)' }}>
              Slide {rehearsalIdx + 1} of {slides.length}
            </p>

            {/* SVG Countdown Ring */}
            <div className="relative flex items-center justify-center">
              <svg width="176" height="176" className="-rotate-90" aria-hidden="true">
                <circle
                  cx="88"
                  cy="88"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--bg-subtle)"
                  strokeWidth="10"
                />
                <circle
                  cx="88"
                  cy="88"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--page-accent-border)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 0.35s linear' }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  data-testid="rehearsal-countdown"
                  className="text-3xl font-bold font-mono-nums"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatMmSs(slideRemaining)}
                </span>
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  of {formatMmSs(currentSlide?.seconds ?? 0)}
                </span>
              </div>
            </div>

            {/* Ahead / Behind Schedule Indicator */}
            <div
              className="w-full rounded-xl px-4 py-2.5 text-xs font-bold"
              style={{
                backgroundColor:
                  scheduleDelta > 2
                    ? 'var(--semantic-error-bg)'
                    : scheduleDelta < -2
                      ? 'var(--semantic-success-bg)'
                      : 'var(--bg-subtle)',
                color:
                  scheduleDelta > 2
                    ? 'var(--semantic-error-text)'
                    : scheduleDelta < -2
                      ? 'var(--semantic-success-text)'
                      : 'var(--text-primary)',
              }}
            >
              {scheduleDelta > 2
                ? `Behind schedule by ${formatMmSs(scheduleDelta)}`
                : scheduleDelta < -2
                  ? `Ahead of schedule by ${formatMmSs(Math.abs(scheduleDelta))}`
                  : 'Right on schedule'}
              <span className="block font-normal mt-0.5 font-mono-nums" style={{ color: 'var(--text-secondary)' }}>
                Total elapsed: {formatMmSs(totalElapsed)} / {formatMmSs(totalPlannedAll)}
              </span>
            </div>

            {/* Playback Controls */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={rehearsalIdx === 0}
                onClick={() => skipToSlide(rehearsalIdx - 1)}
                aria-label="Previous slide"
                className="rounded-xl border p-2.5 disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="interactive-btn flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--page-accent)',
                  borderColor: 'var(--page-accent-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{running ? 'Pause' : totalElapsed > 0 ? 'Resume' : 'Start'}</span>
              </button>

              <button
                type="button"
                onClick={() => skipToSlide(rehearsalIdx + 1)}
                aria-label="Skip to next slide"
                className="rounded-xl border px-3 py-2.5 text-xs font-bold flex items-center gap-1"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Skip</span>
                <SkipForward className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={restartRehearsal}
                aria-label="Restart rehearsal"
                className="rounded-xl border p-2.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Active Slide Prompter Card */}
          <div className="surface-card p-6 sm:p-8 lg:col-span-7 space-y-5">
            <div>
              {currentSlide?.presenter && (
                <p className="text-xs font-bold mb-1" style={{ color: 'var(--page-accent-text)' }}>
                  Presenter: {currentSlide.presenter}
                </p>
              )}
              <h2 className="text-2xl font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                {currentSlide?.sequence}. {currentSlide?.title}
              </h2>
            </div>

            {currentSlide && currentSlide.bullets.length > 0 && (
              <ul className="space-y-2 pl-5 list-disc text-base" style={{ color: 'var(--text-primary)' }}>
                {currentSlide.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}

            <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}>
              <p className="text-xs font-bold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Speaker notes
              </p>
              <p className="text-base leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-primary)' }}>
                {currentSlide?.notes ? currentSlide.notes : 'No speaker notes for this slide.'}
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
