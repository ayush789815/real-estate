import type { ReactNode } from 'react';
import { useExplorer } from '@/store/explorer';

/** Buttons for everything dragging and scrolling can do, and for taking the building apart. */
export function ViewControls({ whole }: { whole: boolean }) {
  const spread = useExplorer((s) => s.spread);
  const setSpread = useExplorer((s) => s.setSpread);
  const setNudge = useExplorer((s) => s.setNudge);
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      <div className="flex">
        <Tool label="Turn left" onClick={() => setNudge({ turn: -Math.PI / 6, zoom: 1 })}>
          <path d="M5 10a7 5 0 1 0 4-4.4M9 2.5v3.6h3.6" />
        </Tool>
        <Tool label="Turn right" onClick={() => setNudge({ turn: Math.PI / 6, zoom: 1 })}>
          <path d="M17 10a7 5 0 1 1-4-4.4M13 2.5v3.6H9.4" />
        </Tool>
        <Tool label="Move closer" onClick={() => setNudge({ turn: 0, zoom: 0.75 })}>
          <path d="M11 5v12M5 11h12" />
        </Tool>
        <Tool label="Move back" onClick={() => setNudge({ turn: 0, zoom: 1 / 0.75 })}>
          <path d="M5 11h12" />
        </Tool>
      </div>
      {whole && (
        <button
          type="button"
          aria-pressed={spread}
          onClick={() => setSpread(!spread)}
          className="h-10 cursor-pointer bg-water px-3 sm:h-11 sm:px-4 text-small leading-none text-white hover:bg-bronze aria-pressed:bg-lamp aria-pressed:text-water"
        >
          Separate the floors
        </button>
      )}
    </div>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-10 cursor-pointer sm:size-11 place-items-center bg-water text-white hover:bg-bronze">
      <svg viewBox="0 0 22 22" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        {children}
      </svg>
    </button>
  );
}
