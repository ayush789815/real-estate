import type { ReactNode } from 'react';

/** A square button with a line drawing, for controls over a 3D view. Keeps the keyboard's place while it is `off`. */
export function Tool({ label, onClick, off = false, children }: { label: string; onClick: () => void; off?: boolean; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} aria-disabled={off || undefined} onClick={off ? undefined : onClick} className="group grid size-10 cursor-pointer sm:size-11 place-items-center bg-water text-white hover:bg-bronze aria-disabled:cursor-default aria-disabled:hover:bg-water">
      <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden className="group-aria-disabled:opacity-35">
        {children}
      </svg>
    </button>
  );
}
