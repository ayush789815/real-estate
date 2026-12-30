import { useRef } from 'react';
import type { Section } from '@/data/sections';
import { useTurn } from './useTurn';

/** The place of a section that visitors don't get yet, in the outline of the page (`?sections=all`). Never shown to visitors. */
export function PlannedSection({ section }: { section: Section }) {
  return section.live ? <Live section={section} /> : <Words section={section} className="pointer-events-auto bg-overcast text-water" />;
}

function Live({ section }: { section: Section }) {
  const ref = useRef<HTMLDivElement>(null);
  useTurn(section.id, ref);
  return (
    <div ref={ref}>
      <Words section={section} className="text-white" plate />
    </div>
  );
}

function Words({ section, className, plate = false }: { section: Section; className: string; plate?: boolean }) {
  return (
    <section id={section.id} aria-labelledby={`${section.id}-title`} className={`relative flex min-h-[120svh] items-start px-edge pt-28 short:pt-20 ${className}`}>
      <div className={plate ? 'bg-water p-6' : ''}>
        <h2 id={`${section.id}-title`} tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] outline-none">
          {section.name}
        </h2>
        <p className="mt-3">{section.built ? 'Built, and hidden until the rooms of the show home are real.' : `Not built yet. Planned for milestone ${section.milestone}.`}</p>
      </div>
    </section>
  );
}
