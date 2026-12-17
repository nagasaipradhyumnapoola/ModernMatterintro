/* Hand-drawn marks: crayon ring, crayon underline, pencil arrow.
   pathLength="1" lets each stroke be drawn from 0 to 1. */

export function MarkFilters() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <filter id="crayon" x="-10%" y="-20%" width="120%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="wobble" />
        <feDisplacementMap in="SourceGraphic" in2="wobble" scale="5" result="line" />
        <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="9" result="wax" />
        <feColorMatrix in="wax" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5.5 3.5" result="grain" />
        <feComposite in="line" in2="grain" operator="in" />
      </filter>
    </svg>
  );
}

export function CrayonRing() {
  return (
    <svg className="mark mark-ring" viewBox="0 0 400 190" preserveAspectRatio="none" aria-hidden="true">
      <path
        pathLength="1"
        d="M318 34 C232 4 92 8 38 62 C-8 110 52 168 172 178 C294 188 386 150 388 92 C390 40 286 12 184 18 C116 22 58 40 30 78"
      />
    </svg>
  );
}

export function CrayonUnderline() {
  return (
    <svg className="mark mark-under" viewBox="0 0 400 50" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" d="M8 20 C120 8 262 8 392 14 C282 20 150 26 62 40 C170 32 262 32 340 38" />
    </svg>
  );
}

export function PencilArrow() {
  return (
    <svg className="mark mark-arrow" viewBox="0 0 80 100" aria-hidden="true">
      <path pathLength="1" d="M62 96 C28 88 22 52 37 10" />
      <path pathLength="1" d="M18 30 C26 24 33 17 38 7 C42 18 48 26 58 32" />
    </svg>
  );
}
