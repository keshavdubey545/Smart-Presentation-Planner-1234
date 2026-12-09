import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, X } from 'lucide-react';

const TOUR_STEPS = [
  {
    title: '1. Setup your presentation',
    body: 'Enter your topic, target audience, and total duration (1–240 minutes), reopen any saved presentation plan, or click "Load sample data" to explore four starter examples.',
  },
  {
    title: '2. Build & balance your outline',
    body: 'Add, reorder, or paste slides from raw notes. Watch the live time-budget bar and use Auto-distribute, Trim, or Suggest Outline to hit your exact budget.',
  },
  {
    title: '3. Time your speaker notes & rehearse',
    body: 'Write notes with live 130 WPM speaking-time estimates, then launch Rehearsal Mode to practice with a live countdown ring and ahead/behind schedule tracker.',
  },
  {
    title: '4. Export or print your plan',
    body: 'Review your slide-by-slide cumulative timeline and print to PDF, copy Markdown, or download JSON and plain text.',
  },
];

export function OnboardingTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);

  if (!open) return null;
  const current = TOUR_STEPS[stepIdx];
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(30, 38, 66, 0.45)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
    >
      <div className="surface-card w-full max-w-md p-6 animate-card-enter">
        <div className="flex items-start justify-between gap-4 mb-3">
          <p className="text-xs font-bold" style={{ color: 'var(--page-accent-text)' }}>
            Quick Guide · Step {stepIdx + 1} of {TOUR_STEPS.length}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walkthrough"
            className="rounded-lg p-1.5 hover:opacity-80"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 id="tour-title" className="text-xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
          {current.title}
        </h2>
        <p className="text-sm leading-relaxed mb-6" style={{ color: 'var(--text-secondary)' }}>
          {current.body}
        </p>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="rounded-xl border px-3.5 py-2 text-sm font-semibold disabled:opacity-40"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            Back
          </button>

          {!isLast ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-bold"
              style={{
                backgroundColor: 'var(--page-accent)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--accent-on-btn)',
              }}
            >
              <span>Next</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStepIdx(0);
                onClose();
              }}
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2 text-sm font-bold"
              style={{
                backgroundColor: 'var(--page-accent)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--accent-on-btn)',
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Got it</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
