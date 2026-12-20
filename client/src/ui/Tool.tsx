import type { ReactNode } from 'react';

/** A square button with a line drawing, for controls over a 3D view. */
export function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-10 cursor-pointer sm:size-11 place-items-center bg-water text-white hover:bg-bronze">
      <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
