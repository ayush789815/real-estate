import type { ReactNode } from 'react';

/**
 * A stretch of scrolling over the 3D view, `length` screens long. Its words rest at the
 * foot of the screen for most of it, clear of what they are about. The camera
 * reckons with this through holdsOf in data/passages.ts.
 */
export function Passage({ length, children }: { length: number; children: ReactNode }) {
  return (
    <div className="flex items-end px-edge pb-[6svh]" style={{ height: `${length * 100}svh` }}>
      <div className="pointer-events-auto sticky bottom-[6svh] w-full max-w-[27rem] bg-overcast p-6 text-water md:p-8 short:max-w-[21rem] short:p-5 [&_:focus-visible]:outline-water">{children}</div>
    </div>
  );
}
