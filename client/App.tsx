import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw, WifiOff } from 'lucide-react';
import { api, ApiError } from './api.ts';
import type { Presentation, User } from '../shared/types.ts';
import { usePreferences } from './hooks/usePreferences.ts';
import { useSlideWorkspace } from './hooks/useSlideWorkspace.ts';
import { TopNav, type AppStep } from './components/TopNav.tsx';
import { OnboardingTour } from './components/OnboardingTour.tsx';
import {
  AccessDeniedIllustration,
  NotFoundIllustration,
} from './components/Illustrations.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { OutlinePage } from './pages/OutlinePage.tsx';
import { NotesPage } from './pages/NotesPage.tsx';
import { ExportPage } from './pages/ExportPage.tsx';

interface RouteState {
  step: AppStep;
  presentationId: number | null;
}

function parseLocationRoute(): RouteState {
  const path = window.location.pathname;
  const match = path.match(/^\/presentations\/(\d+)(?:\/(outline|notes|export))?\/?$/);
  if (match) {
    const id = Number(match[1]);
    const step = (match[2] as AppStep) || 'outline';
    return { step, presentationId: id };
  }
  return { step: 'setup', presentationId: null };
}

function buildRoutePath(step: AppStep, presentationId: number | null): string {
  if (step === 'setup' || !presentationId) return '/setup';
  return `/presentations/${presentationId}/${step}`;
}

export default function App() {
  const {
    theme,
    setTheme,
    font,
    setFont,
    animationsEnabled,
    setAnimationsEnabled,
  } = usePreferences();

  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [demoMode, setDemoMode] = useState(false);

  const [route, setRoute] = useState<RouteState>(parseLocationRoute);
  const [activePresentation, setActivePresentation] = useState<Presentation | null>(null);
  const [loadingPresentation, setLoadingPresentation] = useState(false);
  const [boundaryError, setBoundaryError] = useState<403 | 404 | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  const handleGlobalApiError = useCallback((err: ApiError) => {
    if (err.isNetworkError || err.status === 0) {
      setNetworkError(err.message);
      return;
    }
    if (err.status === 401) {
      setUser(null);
      setActivePresentation(null);
      setBoundaryError(null);
      return;
    }
    if (err.status === 403) {
      setBoundaryError(403);
      return;
    }
    if (err.status === 404) {
      setBoundaryError(404);
    }
  }, []);

  const workspace = useSlideWorkspace(
    activePresentation?.id ?? null,
    [],
    handleGlobalApiError
  );

  const { resetFromServer, flushPendingSave } = workspace;

  const loadPresentationById = useCallback(
    async (id: number) => {
      setLoadingPresentation(true);
      setBoundaryError(null);
      setNetworkError(null);
      try {
        const res = await api.getPresentation(id);
        setActivePresentation(res.presentation);
        resetFromServer(res.slides);
      } catch (err) {
        setActivePresentation(null);
        if (err instanceof ApiError) {
          handleGlobalApiError(err);
        }
      } finally {
        setLoadingPresentation(false);
      }
    },
    [resetFromServer, handleGlobalApiError]
  );

  const bootSession = useCallback(async () => {
    setBooting(true);
    setNetworkError(null);
    try {
      let health;
      try {
        health = await api.getHealth();
      } catch (firstErr) {
        if (
          firstErr instanceof ApiError &&
          (firstErr.isNetworkError || [404, 502, 503].includes(firstErr.status))
        ) {
          await new Promise((r) => setTimeout(r, 750));
          health = await api.getHealth();
        } else {
          throw firstErr;
        }
      }
      setDemoMode(Boolean(health.demoMode));
      try {
        const me = await api.getMe();
        setUser(me.user);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setUser(null);
        } else if (err instanceof ApiError) {
          setNetworkError(err.message);
        }
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setNetworkError(err.message);
      } else {
        setNetworkError('Could not reach Smart Presentation Planner.');
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void bootSession();
  }, [bootSession]);

  // Listen to browser back/forward
  useEffect(() => {
    const onPopState = () => {
      setBoundaryError(null);
      setRoute(parseLocationRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Load presentation whenever authenticated and route targets a presentationId
  useEffect(() => {
    if (!user || boundaryError || route.step === 'setup') return;
    if (route.presentationId && (!activePresentation || activePresentation.id !== route.presentationId)) {
      void loadPresentationById(route.presentationId);
    }
  }, [user, boundaryError, route.step, route.presentationId, activePresentation, loadPresentationById]);

  const navigateTo = useCallback(
    async (nextStep: AppStep, presentationId: number | null = route.presentationId) => {
      await flushPendingSave();
      const nextRoute: RouteState = {
        step: nextStep,
        presentationId,
      };
      const targetUrl = buildRoutePath(nextStep, presentationId);
      if (window.location.pathname !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
      setBoundaryError(null);
      setRoute(nextRoute);
    },
    [route.presentationId, flushPendingSave]
  );

  const handleOpenPresentation = useCallback(
    async (id: number) => {
      await flushPendingSave();
      setBoundaryError(null);
      const targetUrl = buildRoutePath('outline', id);
      window.history.pushState(null, '', targetUrl);
      setRoute({ step: 'outline', presentationId: id });
      await loadPresentationById(id);
    },
    [flushPendingSave, loadPresentationById]
  );

  const handleAuthenticated = useCallback(
    (signedInUser: User) => {
      setUser(signedInUser);
      setBoundaryError(null);
      setNetworkError(null);
      if (route.presentationId) {
        void loadPresentationById(route.presentationId);
      }
    },
    [route.presentationId, loadPresentationById]
  );

  const handleSwitchDemoUser = useCallback(
    async (email: string) => {
      await flushPendingSave();
      try {
        const res = await api.demoLogin(email);
        setUser(res.user);
        setActivePresentation(null);
        resetFromServer([]);
        setBoundaryError(null);
        if (route.presentationId) {
          await loadPresentationById(route.presentationId);
        } else {
          await navigateTo('setup', null);
        }
      } catch (err) {
        if (err instanceof ApiError) {
          handleGlobalApiError(err);
        }
      }
    },
    [flushPendingSave, resetFromServer, route.presentationId, loadPresentationById, navigateTo, handleGlobalApiError]
  );

  const handleLogout = useCallback(async () => {
    await flushPendingSave();
    try {
      await api.logout();
    } catch {
      // ignore network error on logout
    }
    setUser(null);
    setActivePresentation(null);
    resetFromServer([]);
    setBoundaryError(null);
    window.history.pushState(null, '', '/');
    setRoute({ step: 'setup', presentationId: null });
  }, [flushPendingSave, resetFromServer]);

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card p-8 w-full max-w-sm text-center space-y-3">
          <div
            className="mx-auto h-8 w-8 rounded-full border-4 border-t-transparent animate-spin"
            style={{ borderColor: 'var(--accent-outline-border)', borderTopColor: 'transparent' }}
          />
          <p className="text-sm font-semibold" style={{ color: 'var(--text-secondary)' }}>
            Loading Smart Presentation Planner...
          </p>
        </div>
      </div>
    );
  }

  const activeAccentVar =
    route.step === 'outline'
      ? 'var(--accent-outline)'
      : route.step === 'notes'
        ? 'var(--accent-notes)'
        : route.step === 'export'
          ? 'var(--accent-export)'
          : 'var(--accent-setup)';

  const activeAccentBorderVar =
    route.step === 'outline'
      ? 'var(--accent-outline-border)'
      : route.step === 'notes'
        ? 'var(--accent-notes-border)'
        : route.step === 'export'
          ? 'var(--accent-export-border)'
          : 'var(--accent-setup-border)';

  const activeAccentTextVar =
    route.step === 'outline'
      ? 'var(--accent-outline-text)'
      : route.step === 'notes'
        ? 'var(--accent-notes-text)'
        : route.step === 'export'
          ? 'var(--accent-export-text)'
          : 'var(--accent-setup-text)';

  const activeAccentSoftVar =
    route.step === 'outline'
      ? 'var(--accent-outline-soft)'
      : route.step === 'notes'
        ? 'var(--accent-notes-soft)'
        : route.step === 'export'
          ? 'var(--accent-export-soft)'
          : 'var(--accent-setup-soft)';

  return (
    <div
      className="min-h-screen flex flex-col"
      style={
        {
          '--page-accent': activeAccentVar,
          '--page-accent-border': activeAccentBorderVar,
          '--page-accent-text': activeAccentTextVar,
          '--page-accent-soft': activeAccentSoftVar,
        } as React.CSSProperties
      }
    >
      <TopNav
        user={user}
        demoMode={demoMode}
        activeStep={route.step}
        hasActivePresentation={Boolean(activePresentation && !boundaryError)}
        onNavigateStep={(s) => void navigateTo(s)}
        onSwitchDemoUser={(email) => void handleSwitchDemoUser(email)}
        onLogout={() => void handleLogout()}
        theme={theme}
        onThemeChange={setTheme}
        font={font}
        onFontChange={setFont}
        animationsEnabled={animationsEnabled}
        onToggleAnimations={() => setAnimationsEnabled((a) => !a)}
        onOpenTour={() => setTourOpen(true)}
      />

      {networkError && (
        <div
          role="alert"
          className="no-print mx-auto mt-4 w-full max-w-7xl px-4 sm:px-6"
        >
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--semantic-error-bg)',
              color: 'var(--semantic-error-text)',
            }}
          >
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0" />
              <span>{networkError}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setNetworkError(null);
                if (route.presentationId && user) void loadPresentationById(route.presentationId);
                else void bootSession();
              }}
              className="flex items-center gap-1 underline font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {!user ? (
          <AuthPage demoMode={demoMode} onAuthenticated={handleAuthenticated} />
        ) : boundaryError === 403 ? (
          <div className="mx-auto max-w-lg px-4 py-16 text-center">
            <div className="surface-card p-8 space-y-4 animate-card-enter">
              <AccessDeniedIllustration />
              <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Access denied
              </h1>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                This presentation belongs to another account (HTTP 403). You can only view and edit presentations that belong to you ({user.name}).
              </p>
              <button
                type="button"
                onClick={() => {
                  void navigateTo('setup', null);
                }}
                className="interactive-btn inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--accent-setup)',
                  borderColor: 'var(--accent-setup-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to my presentations</span>
              </button>
            </div>
          </div>
        ) : boundaryError === 404 ? (
          <div className="mx-auto max-w-lg px-4 py-16 text-center">
            <div className="surface-card p-8 space-y-4 animate-card-enter">
              <NotFoundIllustration />
              <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
                Presentation not found
              </h1>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                We could not find a presentation at that address (HTTP 404). It may have been
                deleted or the link is invalid.
              </p>
              <button
                type="button"
                onClick={() => {
                  void navigateTo('setup', null);
                }}
                className="interactive-btn inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--accent-setup)',
                  borderColor: 'var(--accent-setup-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Presentation Setup</span>
              </button>
            </div>
          </div>
        ) : route.step === 'setup' ? (
          <SetupPage
            activePresentationId={activePresentation?.id ?? null}
            onOpenPresentation={(id) => void handleOpenPresentation(id)}
            onPresentationUpdated={(updated) => {
              if (activePresentation?.id === updated.id) {
                setActivePresentation(updated);
              }
            }}
            onPresentationDeleted={(deletedId) => {
              if (activePresentation?.id === deletedId) {
                setActivePresentation(null);
                workspace.resetFromServer([]);
              }
            }}
            onGlobalApiError={handleGlobalApiError}
          />
        ) : loadingPresentation || !activePresentation ? (
          <div className="mx-auto max-w-5xl px-4 py-10 space-y-4" aria-busy="true">
            <div className="surface-card h-24 animate-pulse" style={{ opacity: 0.6 }} />
            <div className="surface-card h-44 animate-pulse" style={{ opacity: 0.5 }} />
          </div>
        ) : route.step === 'outline' ? (
          <OutlinePage
            presentation={activePresentation}
            slides={workspace.slides}
            canUndo={workspace.canUndo}
            canRedo={workspace.canRedo}
            saveStatus={workspace.saveStatus}
            saveError={workspace.saveError}
            animationsEnabled={animationsEnabled}
            onApplyEdit={workspace.applyEdit}
            onUndo={workspace.undo}
            onRedo={workspace.redo}
            onReorderOptimistic={workspace.reorderOptimistic}
            onRecordServerReplacement={workspace.recordServerReplacement}
            onRetrySave={workspace.retrySave}
            onPresentationUpdated={(updated) => setActivePresentation(updated)}
            onGlobalApiError={handleGlobalApiError}
            onGoToNotes={() => void navigateTo('notes', activePresentation.id)}
          />
        ) : route.step === 'notes' ? (
          <NotesPage
            presentation={activePresentation}
            slides={workspace.slides}
            saveStatus={workspace.saveStatus}
            onApplyEdit={workspace.applyEdit}
            onGoToExport={() => void navigateTo('export', activePresentation.id)}
            onGoToOutline={() => void navigateTo('outline', activePresentation.id)}
          />
        ) : (
          <ExportPage
            presentation={activePresentation}
            slides={workspace.slides}
            onGlobalApiError={handleGlobalApiError}
          />
        )}
      </main>

      <OnboardingTour open={tourOpen} onClose={() => setTourOpen(false)} />
    </div>
  );
}
