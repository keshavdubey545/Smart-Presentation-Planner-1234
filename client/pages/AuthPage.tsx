import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Layers, LogIn, Mic, Printer, Sparkles, UserPlus } from 'lucide-react';
import { api, ApiError } from '../api.ts';
import type { User } from '../../shared/types.ts';
import { validateLogin, validateRegistration } from '../../shared/validation.ts';
import { WelcomeIllustration } from '../components/Illustrations.tsx';

interface AuthPageProps {
  demoMode: boolean;
  onAuthenticated: (user: User) => void;
}

export function AuthPage({ demoMode, onAuthenticated }: AuthPageProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);
  const [error, setError] = useState<{ field: string | null; message: string } | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (tab === 'register') {
      const check = validateRegistration({ name, email, password });
      if (!check.ok) {
        setError({ field: check.failure.field, message: check.failure.message });
        setShakeKey((k) => k + 1);
        return;
      }
      setLoading(true);
      try {
        const res = await api.register(check.data);
        onAuthenticated(res.user);
      } catch (err) {
        if (err instanceof ApiError) {
          setError({ field: err.field, message: err.message });
        } else {
          setError({ field: null, message: 'Registration failed. Please try again.' });
        }
        setShakeKey((k) => k + 1);
      } finally {
        setLoading(false);
      }
    } else {
      const check = validateLogin({ email, password });
      if (!check.ok) {
        setError({ field: check.failure.field, message: check.failure.message });
        setShakeKey((k) => k + 1);
        return;
      }
      setLoading(true);
      try {
        const res = await api.login(check.data);
        onAuthenticated(res.user);
      } catch (err) {
        if (err instanceof ApiError) {
          setError({ field: err.field, message: err.message });
        } else {
          setError({ field: null, message: 'Sign-in failed. Please try again.' });
        }
        setShakeKey((k) => k + 1);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    setError(null);
    setDemoLoadingEmail(demoEmail);
    try {
      const res = await api.demoLogin(demoEmail);
      onAuthenticated(res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError({ field: err.field, message: err.message });
      } else {
        setError({ field: null, message: 'Could not sign into demo account.' });
      }
      setShakeKey((k) => k + 1);
    } finally {
      setDemoLoadingEmail(null);
    }
  };

  return (
    <div
      className="mx-auto max-w-6xl px-4 py-10 sm:px-6"
      style={
        {
          '--page-accent': 'var(--accent-setup)',
          '--page-accent-border': 'var(--accent-setup-border)',
          '--page-accent-text': 'var(--accent-setup-text)',
          '--page-accent-soft': 'var(--accent-setup-soft)',
        } as React.CSSProperties
      }
    >
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        {/* Welcome Column for Signed-Out Visitors */}
        <section className="lg:col-span-7 space-y-6">
          <div className="surface-card p-6 sm:p-8 space-y-5 animate-card-enter">
            <div className="flex flex-col sm:flex-row sm:items-center gap-6">
              <div className="shrink-0">
                <WelcomeIllustration />
              </div>
              <div className="space-y-2">
                <p className="text-xs font-bold" style={{ color: 'var(--page-accent-text)' }}>
                  Welcome to Smart Presentation Planner
                </p>
                <h1
                  className="text-2xl sm:text-3xl font-bold text-balance"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Structure your talk and timing before designing slides
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Built for everyone—teams, founders pitching, trainers, teachers, students, and speakers. Plan your story, lock your pacing, rehearse live, and export speaker handouts.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 pt-2">
              {[
                {
                  icon: Layers,
                  title: '1. Editable Outline',
                  text: 'Drag slides, add talking points, paste raw notes, and track presenter splits.',
                  soft: 'var(--accent-outline-soft)',
                  border: 'var(--accent-outline-border)',
                  textCol: 'var(--accent-outline-text)',
                },
                {
                  icon: Clock,
                  title: '2. Exact Time Budget',
                  text: 'Live over/under timer with one-click Auto-distribute and Trim fixes.',
                  soft: 'var(--accent-setup-soft)',
                  border: 'var(--accent-setup-border)',
                  textCol: 'var(--accent-setup-text)',
                },
                {
                  icon: Mic,
                  title: '3. 130 WPM Notes & Rehearsal',
                  text: 'Check speaking pace automatically and practice with a countdown ring.',
                  soft: 'var(--accent-notes-soft)',
                  border: 'var(--accent-notes-border)',
                  textCol: 'var(--accent-notes-text)',
                },
                {
                  icon: Printer,
                  title: '4. Instant Handouts',
                  text: 'Print PDFs or download timestamped Markdown, JSON, and plain text.',
                  soft: 'var(--accent-export-soft)',
                  border: 'var(--accent-export-border)',
                  textCol: 'var(--accent-export-text)',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl border p-4 space-y-1"
                    style={{
                      backgroundColor: item.soft,
                      borderColor: item.border,
                    }}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold" style={{ color: item.textCol }}>
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.title}</span>
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Sign In / Register / Demo Switcher Card */}
        <section className="lg:col-span-5">
          <div
            key={shakeKey}
            className={`surface-card p-6 sm:p-7 space-y-5 ${error ? 'animate-shake' : 'animate-card-enter'}`}
          >
            {/* Segmented Login / Register Tabs */}
            <div
              role="tablist"
              aria-label="Account access"
              className="grid grid-cols-2 gap-1 rounded-xl p-1"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors"
                style={
                  tab === 'login'
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log in</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className="flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-colors"
                style={
                  tab === 'register'
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Create account</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {tab === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-sm font-semibold mb-1.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Your name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Jordan Rivera"
                    maxLength={60}
                    className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: error?.field === 'name' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                  {error?.field === 'name' && (
                    <p role="alert" className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                      {error.message}
                    </p>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-semibold mb-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: error?.field === 'email' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {error?.field === 'email' && (
                  <p role="alert" className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {error.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-semibold mb-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'register' ? 'At least 8 characters' : 'Enter password'}
                  className="w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus-visible:ring-2"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: error?.field === 'password' ? 'var(--semantic-error-text)' : 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {error?.field === 'password' && (
                  <p role="alert" className="mt-1 text-xs font-semibold" style={{ color: 'var(--semantic-error-text)' }}>
                    {error.message}
                  </p>
                )}
              </div>

              {error && error.field === null && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--semantic-error-bg)',
                    color: 'var(--semantic-error-text)',
                  }}
                >
                  {error.message}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="interactive-btn flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--page-accent)',
                  borderColor: 'var(--page-accent-border)',
                  color: 'var(--accent-on-btn)',
                }}
              >
                <span>
                  {loading
                    ? tab === 'register'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : tab === 'register'
                      ? 'Create account & start planning'
                      : 'Sign in'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            {/* Demo User Switcher — shown ONLY when DEMO_MODE=true */}
            {demoMode && (
              <div
                className="border-t pt-4 space-y-3"
                style={{ borderColor: 'var(--border-subtle)' }}
                data-testid="demo-switcher"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--page-accent-text)' }}>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Demo user switcher</span>
                  </span>
                  <span className="text-[11px] font-mono-nums" style={{ color: 'var(--text-secondary)' }}>
                    Password: Demo@12345
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={demoLoadingEmail !== null}
                    onClick={() => void handleDemoLogin('alex@example.com')}
                    className="interactive-btn flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent-outline-soft)',
                      borderColor: 'var(--accent-outline-border)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="text-xs font-bold">
                      {demoLoadingEmail === 'alex@example.com' ? 'Signing in...' : 'Alex Morgan'}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      alex@example.com · 4 plans
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={demoLoadingEmail !== null}
                    onClick={() => void handleDemoLogin('priya@example.com')}
                    className="interactive-btn flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--accent-notes-soft)',
                      borderColor: 'var(--accent-notes-border)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="text-xs font-bold">
                      {demoLoadingEmail === 'priya@example.com' ? 'Signing in...' : 'Priya Shah'}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      priya@example.com · 1 plan
                    </span>
                  </button>
                </div>

                <p className="text-[11px] flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--semantic-success-text)' }} />
                  <span>One-click login as Alex or Priya lets you verify 403 ownership protection.</span>
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
