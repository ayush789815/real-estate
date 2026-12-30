import { useEffect, useRef } from 'react';
import { PARTS_OF_BUILDING } from '@/data/buildingTour';
import { Passage } from '@/sections/stage/Passage';
import { useLiveSection } from '@/sections/stage/useLiveSection';
import { useExperience } from '@/store/experience';
import { useStage } from '@/store/stage';

/** Its storeys come apart and close again, then the camera goes to three things worth a closer look. */
export function TheBuilding() {
  const section = useRef<HTMLElement>(null);
  const placeholder = useExperience((s) => s.modelStatus !== 'approved');
  useLiveSection('building', section);

  // The model that comes apart is fetched a screen and a half before it is needed.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && useStage.setState({ approached: true }), { rootMargin: '150% 0px' });
    observer.observe(section.current!);
    return () => {
      observer.disconnect();
      useStage.setState({ approached: false });
    };
  }, []);

  return (
    <section ref={section} id="building" aria-labelledby="building-title" className="relative">
      {PARTS_OF_BUILDING.map(({ id, title, text, length }, i) => (
        <Passage key={id} length={length}>
          {i === 0 ? (
            <h2 id="building-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none">
              {title}
            </h2>
          ) : (
            <h3 className="text-[1.875rem] leading-tight font-light text-balance short:text-[1.5rem]">{title}</h3>
          )}
          <p className="mt-4 text-pretty short:mt-3">{text}</p>
          {i === 0 && placeholder && <p className="mt-3 text-small text-shuttering">Sizes in this section are those of the placeholder model.</p>}
        </Passage>
      ))}
    </section>
  );
}
