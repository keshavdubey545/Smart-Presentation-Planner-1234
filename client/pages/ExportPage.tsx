import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileText, Printer } from 'lucide-react';
import type { Presentation, Slide } from '../../shared/types.ts';
import { computeTimeSummary, computeTimeline, formatMmSs } from '../../shared/timeUtils.ts';
import { api, ApiError } from '../api.ts';

interface ExportPageProps {
  presentation: Presentation;
  slides: Slide[];
  onGlobalApiError: (err: ApiError) => void;
}

export function ExportPage({ presentation, slides, onGlobalApiError }: ExportPageProps) {
  const [copiedMd, setCopiedMd] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const timeline = useMemo(() => computeTimeline(slides), [slides]);
  const summary = useMemo(
    () => computeTimeSummary(slides, presentation.duration_minutes),
    [slides, presentation.duration_minutes]
  );

  const handleCopyMarkdown = async () => {
    setExportError(null);
    try {
      const md = await api.fetchExportText(presentation.id, 'md');
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2500);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setExportError(err.message);
      } else {
        setExportError('Could not copy Markdown to clipboard.');
      }
    }
  };

  const triggerDownload = (format: 'json' | 'md' | 'txt') => {
    window.location.assign(`/api/presentations/${presentation.id}/export?format=${format}&download=1`);
  };

  return (
    <div
      className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6"
      style={
        {
          '--page-accent': 'var(--accent-export)',
          '--page-accent-border': 'var(--accent-export-border)',
          '--page-accent-text': 'var(--accent-export-text)',
          '--page-accent-soft': 'var(--accent-export-soft)',
        } as React.CSSProperties
      }
    >
      {/* Header + Export Actions */}
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold mb-1" style={{ color: 'var(--page-accent-text)' }}>
            Step 4 of 4 · Export Preview
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-balance" style={{ color: 'var(--text-primary)' }}>
            Review, print, or export your speaker plan
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Print-friendly handout with cumulative timestamps and full speaker notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--page-accent)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--accent-on-btn)',
            }}
          >
            <Printer className="h-4 w-4" />
            <span>Print / Save as PDF</span>
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {copiedMd ? <Check className="h-4 w-4" style={{ color: 'var(--semantic-success-text)' }} /> : <Copy className="h-4 w-4" />}
            <span>{copiedMd ? 'Copied Markdown!' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerDownload('json')}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-4 w-4" />
            <span>JSON</span>
          </button>

          <button
            type="button"
            onClick={() => triggerDownload('txt')}
            className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <FileText className="h-4 w-4" />
            <span>.txt</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="no-print rounded-xl px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor: 'var(--semantic-error-bg)',
            color: 'var(--semantic-error-text)',
          }}
        >
          {exportError}
        </div>
      )}

      {/* Printable Document Sheet */}
      <article className="surface-card print-only-clean p-6 sm:p-10 space-y-8">
        <header className="border-b pb-6" style={{ borderColor: 'var(--border-subtle)' }}>
          <h2 className="text-2xl sm:text-3xl font-bold break-words" style={{ color: 'var(--text-primary)' }}>
            {presentation.topic}
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <span>Audience: <strong style={{ color: 'var(--text-primary)' }}>{presentation.audience}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Target duration: <strong className="font-mono-nums" style={{ color: 'var(--text-primary)' }}>{presentation.duration_minutes} min ({formatMmSs(summary.budgetSeconds)})</strong></span>
            <span aria-hidden="true">·</span>
            <span>Planned total: <strong className="font-mono-nums" style={{ color: 'var(--text-primary)' }}>{formatMmSs(summary.totalSeconds)}</strong></span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{slides.length} slides</span>
          </div>
        </header>

        {timeline.length === 0 ? (
          <p className="text-sm py-8 text-center" style={{ color: 'var(--text-secondary)' }}>
            No slides added to this presentation yet.
          </p>
        ) : (
          <div className="space-y-6">
            {timeline.map((slide) => (
              <section
                key={`${slide.id ?? slide.sequence}`}
                className="border-b pb-5 last:border-b-0 last:pb-0 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', breakInside: 'avoid' }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-lg font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                    {slide.sequence}. {slide.title}
                  </h3>
                  <div className="text-xs font-mono-nums font-bold whitespace-nowrap" style={{ color: 'var(--page-accent-text)' }}>
                    {slide.start} – {slide.end} ({formatMmSs(slide.seconds)})
                    {slide.presenter ? ` · ${slide.presenter}` : ''}
                  </div>
                </div>

                {slide.bullets.length > 0 && (
                  <ul className="pl-5 list-disc space-y-1 text-sm" style={{ color: 'var(--text-primary)' }}>
                    {slide.bullets.map((b, bi) => (
                      <li key={bi} className="break-words">{b}</li>
                    ))}
                  </ul>
                )}

                <p className="text-sm leading-relaxed break-words" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Notes:</strong>{' '}
                  {slide.notes ? slide.notes : '(None)'}
                </p>
              </section>
            ))}
          </div>
        )}

        <footer className="border-t pt-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-nums" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
          <span>Total slides: {slides.length}</span>
          <span>
            Planned: {formatMmSs(summary.totalSeconds)} / Target: {formatMmSs(summary.budgetSeconds)} (
            {summary.status === 'exact'
              ? 'Exact fit'
              : summary.status === 'over'
                ? `Over by ${formatMmSs(summary.diffSeconds)}`
                : `Under by ${formatMmSs(Math.abs(summary.diffSeconds))}`}
            )
          </span>
        </footer>
      </article>
    </div>
  );
}
