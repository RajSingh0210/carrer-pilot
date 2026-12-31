/** A route on its way up, with a marker for where you are now. */
export const LogoMark = () => (
  <svg viewBox="0 0 34 34" className="size-9 shrink-0" aria-hidden>
    <path d="M3 28h8L22 7h9" fill="none" stroke="#f0a92c" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="16.5" cy="17.5" r="5" fill="#fff3d2" stroke="var(--background)" strokeWidth="2.4" />
  </svg>
);

export const Logo = () => (
  <span className="inline-flex items-center gap-3 text-lg tracking-tight">
    <LogoMark />
    CareerPilot
  </span>
);
