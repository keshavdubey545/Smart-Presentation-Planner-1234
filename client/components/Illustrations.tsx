import React from 'react';

export type MascotMood = 'happy' | 'calm' | 'worried' | 'celebrate';

export function PlannerMascot({
  mood,
  message,
  className = '',
}: {
  mood: MascotMood;
  message?: string;
  className?: string;
}) {
  const isWorried = mood === 'worried';
  const isCelebrate = mood === 'celebrate' || mood === 'happy';

  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <svg
        width="54"
        height="54"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Friendly owl-timer character */}
        <circle cx="32" cy="34" r="24" fill="var(--page-accent-soft)" stroke="var(--page-accent-border)" strokeWidth="2.5" />
        {/* Little ear tufts / timer lugs */}
        <path d="M16 18L22 10L27 16" fill="var(--page-accent-soft)" stroke="var(--page-accent-border)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M48 18L42 10L37 16" fill="var(--page-accent-soft)" stroke="var(--page-accent-border)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Glasses / Eyes */}
        <circle cx="24" cy="31" r="6" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="2" />
        <circle cx="40" cy="31" r="6" fill="var(--bg-surface)" stroke="var(--text-primary)" strokeWidth="2" />
        <line x1="30" y1="31" x2="34" y2="31" stroke="var(--text-primary)" strokeWidth="2" />
        {isCelebrate ? (
          <>
            <path d="M21 31C22 28.5 26 28.5 27 31" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M37 31C38 28.5 42 28.5 43 31" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round" />
          </>
        ) : (
          <>
            <circle cx="24" cy="31" r="2.2" fill="var(--text-primary)" />
            <circle cx="40" cy="31" r="2.2" fill="var(--text-primary)" />
          </>
        )}
        {/* Eyebrows when worried */}
        {isWorried && (
          <>
            <path d="M19 23L27 25" stroke="var(--semantic-error-text)" strokeWidth="2" strokeLinecap="round" />
            <path d="M45 23L37 25" stroke="var(--semantic-error-text)" strokeWidth="2" strokeLinecap="round" />
            <path d="M51 22C51 22 54 26 52.5 28.5C51.5 30 49.5 29.5 49.5 27.5C49.5 25.5 51 22 51 22Z" fill="var(--page-accent-border)" />
          </>
        )}
        {/* Beak / Mouth */}
        {isWorried ? (
          <path d="M27 43C29.5 40.5 34.5 40.5 37 43" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round" />
        ) : (
          <path d="M26 40C28.5 44.5 35.5 44.5 38 40" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round" />
        )}
        {/* Sparkle */}
        {mood === 'celebrate' && (
          <path d="M54 11L55.5 14.5L59 16L55.5 17.5L54 21L52.5 17.5L49 16L52.5 14.5L54 11Z" fill="var(--page-accent-border)" />
        )}
      </svg>
      {message && (
        <p className="text-sm font-medium leading-snug" style={{ color: 'var(--text-primary)' }}>
          {message}
        </p>
      )}
    </div>
  );
}

export function EmptyStateIllustration() {
  return (
    <svg
      width="180"
      height="130"
      viewBox="0 0 180 130"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <rect x="28" y="24" width="124" height="84" rx="14" fill="var(--page-accent-soft)" stroke="var(--page-accent-border)" strokeWidth="2" strokeDasharray="6 4" />
      <rect x="46" y="40" width="88" height="22" rx="7" fill="var(--bg-surface)" stroke="var(--page-accent-border)" strokeWidth="2" />
      <line x1="58" y1="51" x2="108" y2="51" stroke="var(--page-accent-text)" strokeWidth="3" strokeLinecap="round" />
      <rect x="46" y="70" width="88" height="22" rx="7" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="1.8" />
      <line x1="58" y1="81" x2="96" y2="81" stroke="var(--text-secondary)" strokeWidth="3" strokeLinecap="round" opacity="0.55" />
    </svg>
  );
}

export function AccessDeniedIllustration() {
  return (
    <svg
      width="200"
      height="156"
      viewBox="0 0 200 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <rect x="30" y="34" width="140" height="96" rx="16" fill="var(--bg-subtle)" stroke="var(--border-subtle)" strokeWidth="2" />
      <path d="M30 48C30 40.268 36.268 34 44 34H84L96 46H156C163.732 46 170 52.268 170 60V116C170 123.732 163.732 130 156 130H44C36.268 130 30 123.732 30 116V48Z" fill="var(--bg-surface)" stroke="var(--border-subtle)" strokeWidth="2" />
      <circle cx="100" cy="84" r="30" fill="var(--semantic-error-bg)" stroke="var(--semantic-error-text)" strokeWidth="2.5" />
      <path d="M90 80V74C90 68.477 94.477 64 100 64C105.523 64 110 68.477 110 74V80" stroke="var(--semantic-error-text)" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="86" y="80" width="28" height="20" rx="5" fill="var(--semantic-error-text)" />
      <circle cx="100" cy="90" r="3" fill="var(--bg-surface)" />
    </svg>
  );
}

export function WelcomeIllustration() {
  return (
    <svg
      width="240"
      height="156"
      viewBox="0 0 240 156"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <rect x="18" y="20" width="204" height="116" rx="18" fill="var(--accent-outline-soft)" stroke="var(--accent-outline-border)" strokeWidth="2" />
      <rect x="34" y="36" width="96" height="44" rx="10" fill="var(--bg-surface)" stroke="var(--accent-setup-border)" strokeWidth="2" />
      <rect x="46" y="48" width="44" height="7" rx="3.5" fill="var(--accent-setup-border)" />
      <rect x="46" y="61" width="68" height="6" rx="3" fill="var(--border-subtle)" />
      <rect x="34" y="90" width="96" height="30" rx="10" fill="var(--bg-surface)" stroke="var(--accent-notes-border)" strokeWidth="2" />
      <rect x="46" y="102" width="56" height="6" rx="3" fill="var(--accent-notes-border)" />
      <circle cx="174" cy="76" r="34" fill="var(--bg-surface)" stroke="var(--accent-export-border)" strokeWidth="2.5" />
      <path d="M174 54V76L190 86" stroke="var(--accent-export-text)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="174" cy="76" r="4" fill="var(--accent-export-text)" />
      <path d="M196 34L198 38.5L202.5 40.5L198 42.5L196 47L194 42.5L189.5 40.5L194 38.5L196 34Z" fill="var(--accent-setup-border)" />
    </svg>
  );
}

export function NotFoundIllustration() {
  return (
    <svg
      width="190"
      height="148"
      viewBox="0 0 190 148"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="mx-auto"
    >
      <circle cx="95" cy="74" r="46" fill="var(--page-accent-soft)" stroke="var(--page-accent-border)" strokeWidth="2" />
      <circle cx="95" cy="74" r="34" fill="var(--bg-surface)" stroke="var(--page-accent-border)" strokeWidth="2.5" />
      <path d="M84 64C84 58.5 89 55 95 55C101 55 106 58.5 106 64C106 69 99 72 95 76V81" stroke="var(--page-accent-text)" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="95" cy="91" r="2.5" fill="var(--page-accent-text)" />
    </svg>
  );
}
