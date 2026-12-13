type Mode = "light" | "dark";

// App name in the expanded sidebar.
export function OpenUIWordmark({ mode }: { mode: Mode }) {
  return (
    <div className="openui-agent-sidebar-header__agent-name wf-wordmark" data-mode={mode}>
      <img src="/wayfare-logo.svg" alt="" width={26} height={26} />
      <span>Wayfare</span>
    </div>
  );
}

/** Wordmark for the thread header: name plus a short tagline. */
export function HeaderBrand() {
  return (
    <span className="wf-brand">
      <span className="wf-brand__name">Wayfare</span>
      <span className="wf-brand__tag">trip planner</span>
    </span>
  );
}

/** Always-visible light/dark switch for the header (the sidebar one hides when it collapses). */
export function ThemeSwitch({ mode, onChange }: { mode: Mode; onChange: (next: Mode) => void }) {
  const dark = mode === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      className="wf-theme-switch"
      aria-label={label}
      title={label}
      onClick={() => onChange(dark ? "light" : "dark")}
    >
      {dark ? (
        // Sun
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v2.5M12 19.5V22M4.2 4.2l1.8 1.8M18 18l1.8 1.8M2 12h2.5M19.5 12H22M4.2 19.8 6 18M18 6l1.8-1.8" />
        </svg>
      ) : (
        // Moon
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        </svg>
      )}
    </button>
  );
}
