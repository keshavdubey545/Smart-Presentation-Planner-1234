import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  DatabaseZap,
  FlaskConical,
  FolderOpen,
  Pencil,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '../api.ts';
import type { Presentation, SelfTestResult } from '../../shared/types.ts';
import { validatePresentation } from '../../shared/validation.ts';
import { formatMmSs } from '../../shared/timeUtils.ts';
import { EmptyStateIllustration } from '../components/Illustrations.tsx';

interface SetupPageProps {
  activePresentationId: number | null;
  onOpenPresentation: (id: number) => void;
  onPresentationUpdated: (pres: Presentation) => void;
  onPresentationDeleted: (id: number) => void;
  onGlobalApiError: (err: ApiError) => void;
}

export function SetupPage({
  activePresentationId,
  onOpenPresentation,
  onPresentationUpdated,
  onPresentationDeleted,
  onGlobalApiError,
}: SetupPageProps) {
  const topicInputRef = useRef<HTMLInputElement>(null);

  // Create form state
  const [topic, setTopic] = useState('');
  const [audience, setAudience] = useState('');
  const [durationInput, setDurationInput] = useState('10');
  const [formError, setFormError] = useState<{ field: string | null; message: string } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [creating, setCreating] = useState(false);

  // Presentations list & pagination
  const [presentations, setPresentations] = useState<Presentation[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 50;
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  // Rename / Edit state
  const [editingPres, setEditingPres] = useState<Presentation | null>(null);
  const [editTopic, setEditTopic] = useState('');
  const [editAudience, setEditAudience] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [editError, setEditError] = useState<{ field: string | null; message: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete, Duplicate & Sample Data state
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // In-app Self-Test Panel
  const [selfTestResults, setSelfTestResults] = useState<SelfTestResult[] | null>(null);
  const [runningSelfTests, setRunningSelfTests] = useState(false);
  const [selfTestError, setSelfTestError] = useState<string | null>(null);

  const loadList = useCallback(
    async (pageOffset = offset) => {
      setLoadingList(true);
      setListError(null);
      try {
        const res = await api.listPresentations(limit, pageOffset);
        setPresentations(res.presentations);
        setTotal(res.total);
      } catch (err) {
        if (err instanceof ApiError) {
          onGlobalApiError(err);
          setListError(err.message);
        } else {
          setListError('Could not load your presentations.');
        }
      } finally {
        setLoadingList(false);
      }
    },
    [offset, onGlobalApiError]
  );

  useEffect(() => {
    void loadList(offset);
  }, [offset, loadList]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedbackBanner(null);

    const check = validatePresentation({
      topic,
      audience,
      duration_minutes: durationInput,
    });
    if (!check.ok) {
      setFormError({ field: check.failure.field, message: check.failure.message });
      setShakeKey((k) => k + 1);
      return;
    }

    setCreating(true);
    try {
      const res = await api.createPresentation({
        topic: check.data.topic,
        audience: check.data.audience,
        duration_minutes: check.data.duration_minutes,
      });
      setTopic('');
      setAudience('');
      setDurationInput('10');
      setFeedbackBanner(`Created "${res.presentation.topic}". Opening Outline Editor...`);
      await loadList(0);
      setOffset(0);
      onOpenPresentation(res.presentation.id);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setFormError({ field: err.field, message: err.message });
        setShakeKey((k) => k + 1);
      } else {
        setFormError({ field: null, message: 'Failed to create presentation.' });
      }
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (pres: Presentation) => {
    setEditingPres(pres);
    setEditTopic(pres.topic);
    setEditAudience(pres.audience);
    setEditDuration(String(pres.duration_minutes));
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPres) return;
    setEditError(null);

    const check = validatePresentation({
      topic: editTopic,
      audience: editAudience,
      duration_minutes: editDuration,
    });
    if (!check.ok) {
      setEditError({ field: check.failure.field, message: check.failure.message });
      return;
    }

    setSavingEdit(true);
    try {
      const res = await api.updatePresentation(editingPres.id, {
        topic: check.data.topic,
        audience: check.data.audience,
        duration_minutes: check.data.duration_minutes,
      });
      setPresentations((prev) =>
        prev.map((p) => (p.id === res.presentation.id ? res.presentation : p))
      );
      onPresentationUpdated(res.presentation);
      setEditingPres(null);
      setFeedbackBanner(`Updated "${res.presentation.topic}". Existing slides were kept untouched.`);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setEditError({ field: err.field, message: err.message });
      } else {
        setEditError({ field: null, message: 'Could not update presentation.' });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDuplicate = async (pres: Presentation) => {
    setBusyId(pres.id);
    setFeedbackBanner(null);
    try {
      const res = await api.duplicatePresentation(pres.id);
      setFeedbackBanner(`Duplicated "${pres.topic}" as "${res.presentation.topic}".`);
      await loadList(offset);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setListError(err.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setFeedbackBanner(null);
    try {
      await api.deletePresentation(id);
      setConfirmDeleteId(null);
      onPresentationDeleted(id);
      setFeedbackBanner('Presentation deleted.');
      await loadList(offset);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setListError(err.message);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadSampleData = async () => {
    setLoadingSample(true);
    setListError(null);
    setFeedbackBanner(null);
    try {
      await api.loadSampleData();
      setFeedbackBanner('Loaded 4 sample presentation plans into your workspace.');
      setOffset(0);
      await loadList(0);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setListError(err.message);
      } else {
        setListError('Could not load sample presentations.');
      }
    } finally {
      setLoadingSample(false);
    }
  };

  const handleRunSelfTests = async () => {
    setRunningSelfTests(true);
    setSelfTestError(null);
    try {
      const res = await api.runSelfTests();
      setSelfTestResults(res.results);
    } catch (err) {
      if (err instanceof ApiError) {
        onGlobalApiError(err);
        setSelfTestError(err.message);
      } else {
        setSelfTestError('Failed to execute isolated self-tests.');
      }
    } finally {
      setRunningSelfTests(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  return (
    <div
      className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-8"
      style={
        {
          '--page-accent': 'var(--accent-setup)',
          '--page-accent-border': 'var(--accent-setup-border)',
          '--page-accent-text': 'var(--accent-setup-text)',
          '--page-accent-soft': 'var(--accent-setup-soft)',
        } as React.CSSProperties
      }
    >
      {/* Page Header */}
      <div className="space-y-1">
        <p className="text-xs font-bold" style={{ color: 'var(--page-accent-text)' }}>
          Step 1 of 4 · Presentation Setup
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-balance" style={{ color: 'var(--text-primary)' }}>
          Plan your story, structure, and speaking pace
        </h1>
        <p className="text-sm max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
          Built for pitches, workshops, team reviews, classes, keynotes, and talks—create a new plan or reopen a saved one below.
        </p>
      </div>

      {feedbackBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold"
          style={{
            backgroundColor: 'var(--semantic-success-bg)',
            color: 'var(--semantic-success-text)',
          }}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{feedbackBanner}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            aria-label="Dismiss notice"
            className="p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main 2-column workspace: Create Form + My Presentations */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
        {/* Create Presentation Card */}
        <section
          key={shakeKey}
          aria-labelledby="create-pres-heading"
          className={`surface-card p-6 lg:col-span-5 ${formError ? 'animate-shake' : ''}`}
        >
          <h2 id="create-pres-heading" className="text-lg font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
            New presentation plan
          </h2>
          <p className="text-xs mb-5" style={{ color: 'var(--text-secondary)' }}>
            Set your topic, audience, and target time before building your outline.
          </p>

          <form onSubmit={handleCreate} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="setup-topic"
                className="block text-sm font-semibold mb-1.5"
                style={{ color: 'var(--text-primary)' }}
              >
                Presentation topic
              </label>
              <input
                ref={topicInputRef}
                id="setup-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Q3 Product Roadmap & Launch Plan"
                maxLength={120}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor:
                    formError?.field === 'topic'
                      ? 'var(--semantic-error-text)'
                      : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="mt-1 flex items-center justify-between text-xs">
                {formError?.field === 'topic' ? (
                  <span role="alert" className="font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {formError.message}
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-secondary)' }}>3 to 120 characters</span>
                )}
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {topic.trim().length}/120
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="setup-audience"
                className="block text-sm font-semibold mb-1.5"
                style={{ color: 'var(--text-primary)' }}
              >
                Target audience
              </label>
              <input
                id="setup-audience"
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g. Board members, Class of 30, or Conference attendees"
                maxLength={120}
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor:
                    formError?.field === 'audience'
                      ? 'var(--semantic-error-text)'
                      : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {formError?.field === 'audience' && (
                <p role="alert" className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                  {formError.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="setup-duration"
                className="block text-sm font-semibold mb-1.5"
                style={{ color: 'var(--text-primary)' }}
              >
                Duration (minutes)
              </label>
              <input
                id="setup-duration"
                type="text"
                inputMode="numeric"
                value={durationInput}
                onChange={(e) => setDurationInput(e.target.value)}
                placeholder="1 to 240"
                className="w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono-nums focus:outline-none focus-visible:ring-2"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor:
                    formError?.field === 'duration_minutes'
                      ? 'var(--semantic-error-text)'
                      : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {formError?.field === 'duration_minutes' ? (
                <p
                  role="alert"
                  className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold"
                  style={{ color: 'var(--semantic-error-text)' }}
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{formError.message}</span>
                </p>
              ) : (
                <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Whole number from 1 to 240 minutes.
                </p>
              )}
            </div>

            {formError && formError.field === null && (
              <div
                role="alert"
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--semantic-error-bg)',
                  color: 'var(--semantic-error-text)',
                }}
              >
                {formError.message}
              </div>
            )}

            <button
              type="submit"
              disabled={creating}
              className="interactive-btn flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold disabled:opacity-60"
              style={{
                backgroundColor: 'var(--page-accent)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--accent-on-btn)',
              }}
            >
              <Plus className="h-4 w-4" />
              <span>{creating ? 'Creating plan...' : 'Create presentation plan'}</span>
            </button>
          </form>
        </section>

        {/* My Presentations Card List */}
        <section aria-labelledby="my-presentations-heading" className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="my-presentations-heading" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
              My presentations ({total})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={loadingSample}
                onClick={() => void handleLoadSampleData()}
                className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--page-accent-border)',
                  color: 'var(--page-accent-text)',
                }}
              >
                <DatabaseZap className="h-3.5 w-3.5" />
                <span>{loadingSample ? 'Loading samples...' : 'Load sample data'}</span>
              </button>

              {total > limit && (
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <button
                    type="button"
                    disabled={offset === 0}
                    onClick={() => setOffset((o) => Math.max(0, o - limit))}
                    className="rounded-lg border p-1.5 disabled:opacity-40"
                    aria-label="Previous page"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={offset + limit >= total}
                    onClick={() => setOffset((o) => o + limit)}
                    className="rounded-lg border p-1.5 disabled:opacity-40"
                    aria-label="Next page"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {listError && (
            <div
              role="alert"
              className="rounded-xl px-4 py-3 text-sm font-semibold flex items-center justify-between"
              style={{
                backgroundColor: 'var(--semantic-error-bg)',
                color: 'var(--semantic-error-text)',
              }}
            >
              <span>{listError}</span>
              <button type="button" onClick={() => loadList(offset)} className="underline text-xs">
                Retry
              </button>
            </div>
          )}

          {loadingList ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading presentations">
              {[1, 2].map((idx) => (
                <div
                  key={idx}
                  className="surface-card h-28 animate-pulse p-5"
                  style={{ opacity: 0.6 }}
                />
              ))}
            </div>
          ) : presentations.length === 0 ? (
            <div className="surface-card p-8 text-center">
              <EmptyStateIllustration />
              <h3 className="mt-4 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                No presentations yet
              </h3>
              <p className="mt-1 text-sm max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
                Start a fresh plan or load four general-audience examples (including team multi-presenter and over-time decks) to explore right away.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => topicInputRef.current?.focus()}
                  className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold"
                  style={{
                    backgroundColor: 'var(--page-accent)',
                    borderColor: 'var(--page-accent-border)',
                    color: 'var(--accent-on-btn)',
                  }}
                >
                  <Plus className="h-4 w-4" />
                  <span>Create your first presentation</span>
                </button>
                <button
                  type="button"
                  disabled={loadingSample}
                  onClick={() => void handleLoadSampleData()}
                  className="interactive-btn flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-bold disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <DatabaseZap className="h-4 w-4" />
                  <span>{loadingSample ? 'Loading samples...' : 'Load sample data'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3" data-testid="presentations-list">
              {presentations.map((pres) => {
                const isSelected = pres.id === activePresentationId;
                const budgetSec = pres.duration_minutes * 60;
                const plannedSec = pres.total_seconds ?? 0;
                const diff = plannedSec - budgetSec;
                const slideCount = pres.slide_count ?? 0;

                let timingLabel = 'No slides yet';
                let timingColor = 'var(--text-secondary)';
                if (slideCount > 0) {
                  if (diff > 0) {
                    timingLabel = `Over by ${formatMmSs(diff)}`;
                    timingColor = 'var(--semantic-error-text)';
                  } else if (diff < 0) {
                    timingLabel = `Under by ${formatMmSs(Math.abs(diff))}`;
                    timingColor = 'var(--semantic-warning-text)';
                  } else {
                    timingLabel = 'Exact fit';
                    timingColor = 'var(--semantic-success-text)';
                  }
                }

                return (
                  <article
                    key={pres.id}
                    className="surface-card p-5 animate-card-enter transition-colors"
                    style={{
                      borderColor: isSelected ? 'var(--page-accent-border)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-1">
                        <h3
                          className="text-base font-bold break-words"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {pres.topic}
                        </h3>
                        <p className="text-xs break-words" style={{ color: 'var(--text-secondary)' }}>
                          <span>Audience: {pres.audience}</span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{pres.duration_minutes} min target</span>
                          <span aria-hidden="true"> · </span>
                          <span className="tabular-nums">{slideCount} slides</span>
                          <span aria-hidden="true"> · </span>
                          <span className="font-semibold tabular-nums" style={{ color: timingColor }}>
                            {timingLabel}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenPresentation(pres.id)}
                          aria-label={`Open ${pres.topic}`}
                          className="interactive-btn flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--page-accent)',
                            borderColor: 'var(--page-accent-border)',
                            color: 'var(--accent-on-btn)',
                          }}
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(pres)}
                          aria-label={`Rename or edit ${pres.topic}`}
                          className="interactive-btn flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === pres.id}
                          onClick={() => handleDuplicate(pres)}
                          aria-label={`Duplicate ${pres.topic}`}
                          className="interactive-btn flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === pres.id}
                          onClick={() => setConfirmDeleteId(pres.id)}
                          aria-label={`Delete ${pres.topic}`}
                          className="interactive-btn flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                          style={{
                            backgroundColor: 'var(--semantic-error-bg)',
                            borderColor: 'transparent',
                            color: 'var(--semantic-error-text)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {confirmDeleteId === pres.id && (
                      <div
                        className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl p-3"
                        style={{
                          backgroundColor: 'var(--semantic-error-bg)',
                          color: 'var(--semantic-error-text)',
                        }}
                      >
                        <span className="text-xs font-semibold">
                          Delete &ldquo;{pres.topic}&rdquo; and all of its slides permanently?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border px-3 py-1.5 text-xs font-semibold"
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
                            disabled={busyId === pres.id}
                            onClick={() => handleDelete(pres.id)}
                            className="rounded-lg px-3 py-1.5 text-xs font-bold"
                            style={{
                              backgroundColor: 'var(--semantic-error-text)',
                              color: 'var(--bg-surface)',
                            }}
                          >
                            {busyId === pres.id ? 'Deleting...' : 'Confirm delete'}
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* In-App Isolated Self-Tests Panel (logged-in users only; runs against temporary :memory: DB) */}
      <section aria-labelledby="selftest-heading" className="surface-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="selftest-heading" className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <FlaskConical className="h-4 w-4" style={{ color: 'var(--page-accent-text)' }} />
              <span>Run self-tests (isolated temporary database)</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Executes all 6 server verification scenarios (validation, persistence, reorder, autofix trim, 403/404/401, mock suggest) on a disposable in-memory SQLite database without touching your saved plans.
            </p>
          </div>
          <button
            type="button"
            disabled={runningSelfTests}
            onClick={() => void handleRunSelfTests()}
            className="interactive-btn flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-60"
            style={{
              backgroundColor: 'var(--page-accent-soft)',
              borderColor: 'var(--page-accent-border)',
              color: 'var(--page-accent-text)',
            }}
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>{runningSelfTests ? 'Running 6 checks...' : 'Run self-tests'}</span>
          </button>
        </div>

        {selfTestError && (
          <p role="alert" className="text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
            {selfTestError}
          </p>
        )}

        {selfTestResults && (
          <div className="grid gap-2.5 sm:grid-cols-2" data-testid="selftest-results">
            {selfTestResults.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border p-3.5 space-y-1"
                style={{
                  backgroundColor: item.passed ? 'var(--semantic-success-bg)' : 'var(--semantic-error-bg)',
                  borderColor: 'transparent',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span style={{ color: item.passed ? 'var(--semantic-success-text)' : 'var(--semantic-error-text)' }}>
                    {item.id}: {item.name}
                  </span>
                  {item.passed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--semantic-success-text)' }} />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0" style={{ color: 'var(--semantic-error-text)' }} />
                  )}
                </div>
                <p className="text-[11px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rename / Edit Modal */}
      {editingPres && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(30, 38, 66, 0.45)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-pres-title"
        >
          <div className="surface-card w-full max-w-md p-6 animate-card-enter">
            <div className="flex items-center justify-between mb-4">
              <h2 id="edit-pres-title" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                Edit presentation details
              </h2>
              <button
                type="button"
                onClick={() => setEditingPres(null)}
                aria-label="Close edit dialog"
                className="p-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="edit-topic" className="block text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Topic
                </label>
                <input
                  id="edit-topic"
                  type="text"
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: editError?.field === 'topic' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {editError?.field === 'topic' && (
                  <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {editError.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="edit-audience" className="block text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Audience
                </label>
                <input
                  id="edit-audience"
                  type="text"
                  value={editAudience}
                  onChange={(e) => setEditAudience(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: editError?.field === 'audience' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {editError?.field === 'audience' && (
                  <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {editError.message}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="edit-duration" className="block text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Duration (minutes)
                </label>
                <input
                  id="edit-duration"
                  type="text"
                  inputMode="numeric"
                  value={editDuration}
                  onChange={(e) => setEditDuration(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-sm font-mono-nums"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor:
                      editError?.field === 'duration_minutes' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {editError?.field === 'duration_minutes' && (
                  <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {editError.message}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingPres(null)}
                  className="rounded-xl border px-4 py-2 text-sm font-semibold"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="interactive-btn rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--page-accent)',
                    borderColor: 'var(--page-accent-border)',
                    color: 'var(--accent-on-btn)',
                  }}
                >
                  {savingEdit ? 'Saving...' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
