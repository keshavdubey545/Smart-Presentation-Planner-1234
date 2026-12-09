import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Layers,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Palette,
  Printer,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import type { User } from '../../shared/types.ts';
import { FONT_OPTIONS, type FontChoice, type ThemeMode } from '../../shared/themeTokens.ts';

export type AppStep = 'setup' | 'outline' | 'notes' | 'export';

interface TopNavProps {
  user: User | null;
  demoMode: boolean;
  activeStep: AppStep;
  hasActivePresentation: boolean;
  onNavigateStep: (step: AppStep) => void;
  onSwitchDemoUser: (email: string) => void;
  onLogout: () => void;
  theme: ThemeMode;
  onThemeChange: (t: ThemeMode) => void;
  font: FontChoice;
  onFontChange: (f: FontChoice) => void;
  animationsEnabled: boolean;
  onToggleAnimations: () => void;
  onOpenTour: () => void;
}

const STEPS: Array<{
  key: AppStep;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accentVar: string;
  borderVar: string;
}> = [
  {
    key: 'setup',
    label: 'Setup',
    icon: SlidersHorizontal,
    accentVar: 'var(--accent-setup)',
    borderVar: 'var(--accent-setup-border)',
  },
  {
    key: 'outline',
    label: 'Outline',
    icon: Layers,
    accentVar: 'var(--accent-outline)',
    borderVar: 'var(--accent-outline-border)',
  },
  {
    key: 'notes',
    label: 'Notes',
    icon: Mic,
    accentVar: 'var(--accent-notes)',
    borderVar: 'var(--accent-notes-border)',
  },
  {
    key: 'export',
    label: 'Export',
    icon: Printer,
    accentVar: 'var(--accent-export)',
    borderVar: 'var(--accent-export-border)',
  },
];

export function TopNav({
  user,
  demoMode,
  activeStep,
  hasActivePresentation,
  onNavigateStep,
  onSwitchDemoUser,
  onLogout,
  theme,
  onThemeChange,
  font,
  onFontChange,
  animationsEnabled,
  onToggleAnimations,
  onOpenTour,
}: TopNavProps) {
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const appearanceRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (appearanceRef.current && !appearanceRef.current.contains(e.target as Node)) {
        setAppearanceOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    };
    if (appearanceOpen || accountOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [appearanceOpen, accountOpen]);

  return (
    <header
      className="no-print sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3 lg:gap-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => user && onNavigateStep('setup')}
          className="text-left text-sm sm:text-base font-bold tracking-tight truncate min-w-0 focus:outline-none focus-visible:ring-2 rounded-lg px-1 py-1"
          style={{ color: 'var(--text-primary)' }}
        >
          Smart Presentation Planner
        </button>

        {/* Zone 2: Persistent 4-step progress stepper (signed-in view) */}
        {user && (
          <nav
            aria-label="Presentation planning steps"
            className="hidden lg:flex items-center gap-1.5"
          >
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              const isActive = activeStep === step.key;
              const disabled = step.key !== 'setup' && !hasActivePresentation;
              return (
                <React.Fragment key={step.key}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onNavigateStep(step.key)}
                    aria-current={isActive && !disabled ? 'step' : undefined}
                    className="interactive-btn flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2"
                    style={
                      isActive && !disabled
                        ? {
                            backgroundColor: step.accentVar,
                            borderColor: step.borderVar,
                            color: 'var(--accent-on-btn)',
                          }
                        : {
                            color: 'var(--text-secondary)',
                            borderColor: 'transparent',
                            backgroundColor: 'transparent',
                          }
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{step.label}</span>
                  </button>
                  {index < STEPS.length - 1 && (
                    <ChevronRight
                      className="h-4 w-4 shrink-0 opacity-45"
                      aria-hidden="true"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </nav>
        )}

        {/* Zone 3: Appearance + Account Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="relative" ref={appearanceRef}>
            <button
              type="button"
              onClick={() => {
                setAccountOpen(false);
                setAppearanceOpen((o) => !o);
              }}
              aria-expanded={appearanceOpen}
              aria-haspopup="true"
              className="interactive-btn flex items-center gap-1.5 rounded-xl border px-2.5 py-2 sm:px-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2"
              style={{
                backgroundColor: 'var(--page-accent-soft)',
                borderColor: 'var(--page-accent-border)',
                color: 'var(--text-primary)',
              }}
            >
              <Palette className="h-4 w-4 shrink-0" style={{ color: 'var(--page-accent-text)' }} />
              <span className="hidden sm:inline">Appearance</span>
            </button>

            {appearanceOpen && (
              <div
                role="dialog"
                aria-label="Appearance settings"
                className="surface-card absolute right-0 mt-2 w-80 p-4 z-50 animate-card-enter"
              >
                {/* Theme Switcher */}
                <div className="pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <p className="text-xs font-bold mb-2" style={{ color: 'var(--text-secondary)' }}>
                    Theme
                  </p>
                  <div
                    className="grid grid-cols-3 gap-1 rounded-lg p-1"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {(
                      [
                        { id: 'light', label: 'Light', icon: Sun },
                        { id: 'dark', label: 'Dark', icon: Moon },
                        { id: 'system', label: 'System', icon: Monitor },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = theme === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onThemeChange(opt.id)}
                          className="flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold whitespace-nowrap"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-primary)',
                                  boxShadow: '0 1px 3px rgba(30,38,66,0.08)',
                                }
                              : { color: 'var(--text-secondary)' }
                          }
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font Switcher (5 open-licensed bundled fonts) */}
                <div className="py-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <label
                    htmlFor="font-switcher-select"
                    className="block text-xs font-bold mb-2"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    Typography (5 fonts)
                  </label>
                  <select
                    id="font-switcher-select"
                    value={font}
                    onChange={(e) => onFontChange(e.target.value as FontChoice)}
                    className="w-full rounded-lg border px-2.5 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {FONT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} — {opt.description.split('—')[0].trim()}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Animations & Tour */}
                <div className="pt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Playful animations
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={animationsEnabled}
                      onClick={onToggleAnimations}
                      className="rounded-lg border px-2.5 py-1 text-xs font-bold"
                      style={{
                        backgroundColor: animationsEnabled ? 'var(--page-accent)' : 'var(--bg-subtle)',
                        color: animationsEnabled ? 'var(--accent-on-btn)' : 'var(--text-secondary)',
                        borderColor: animationsEnabled ? 'var(--page-accent-border)' : 'var(--border-subtle)',
                      }}
                    >
                      {animationsEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAppearanceOpen(false);
                      onOpenTour();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Compass className="h-4 w-4" style={{ color: 'var(--page-accent-text)' }} />
                    <span>Quick 4-step walkthrough</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {user && (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => {
                  setAppearanceOpen(false);
                  setAccountOpen((o) => !o);
                }}
                aria-expanded={accountOpen}
                aria-haspopup="true"
                aria-label={`Account menu for ${user.name}`}
                className="interactive-btn flex items-center gap-1.5 rounded-xl border px-2.5 py-2 sm:px-3 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <UserIcon className="h-4 w-4 shrink-0" style={{ color: 'var(--page-accent-text)' }} />
                <span className="max-w-[5.25rem] sm:max-w-[9rem] truncate">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60 shrink-0" />
              </button>

              {accountOpen && (
                <div
                  role="dialog"
                  aria-label="Account menu"
                  className="surface-card absolute right-0 mt-2 w-64 p-3.5 z-50 space-y-3 animate-card-enter"
                >
                  <div className="pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {user.name}
                    </p>
                    <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                      {user.email}
                    </p>
                  </div>

                  {demoMode && (
                    <div className="pb-2 border-b space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      <p className="flex items-center gap-1 text-[11px] font-bold" style={{ color: 'var(--page-accent-text)' }}>
                        <Sparkles className="h-3 w-3" />
                        <span>Switch demo user</span>
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onSwitchDemoUser('alex@example.com');
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor:
                            user.email === 'alex@example.com' ? 'var(--accent-outline-soft)' : 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span>Alex Morgan</span>
                        {user.email === 'alex@example.com' && <span className="text-[10px] font-bold">Active</span>}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountOpen(false);
                          onSwitchDemoUser('priya@example.com');
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor:
                            user.email === 'priya@example.com' ? 'var(--accent-notes-soft)' : 'var(--bg-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <span>Priya Shah</span>
                        {user.email === 'priya@example.com' && <span className="text-[10px] font-bold">Active</span>}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen(false);
                      onLogout();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--semantic-error-bg)',
                      color: 'var(--semantic-error-text)',
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Compact mobile/tablet stepper row */}
      {user && (
        <nav
          aria-label="Presentation steps mobile"
          className="flex lg:hidden items-center justify-around border-t px-2 py-1.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isActive = activeStep === step.key;
            const disabled = step.key !== 'setup' && !hasActivePresentation;
            return (
              <button
                key={step.key}
                type="button"
                disabled={disabled}
                onClick={() => onNavigateStep(step.key)}
                className="flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap disabled:opacity-40"
                style={
                  isActive && !disabled
                    ? {
                        backgroundColor: step.accentVar,
                        borderColor: step.borderVar,
                        color: 'var(--accent-on-btn)',
                      }
                    : { color: 'var(--text-secondary)', borderColor: 'transparent' }
                }
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{step.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
