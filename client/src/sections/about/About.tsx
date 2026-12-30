import { ABOUT } from '@/data/about';

export function About() {
  const [first, ...rest] = ABOUT.words;
  return (
    <section id="about" aria-labelledby="about-title" className="pointer-events-auto relative bg-overcast px-edge py-24 md:py-36 short:py-16">
      <div className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_25rem] xl:gap-x-24">
        <div>
          <h2 id="about-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none">
            About Oriel
          </h2>
          <p className="mt-8 max-w-[34ch] text-[1.625rem] leading-snug font-light text-pretty md:text-[2rem]">{first}</p>
          {rest.map((paragraph) => (
            <p key={paragraph} className="mt-6 max-w-[56ch] text-pretty">
              {paragraph}
            </p>
          ))}
          {ABOUT.sample && <p className="mt-6 text-small text-shuttering">Sample text, standing in for the developer’s own.</p>}
        </div>
        <dl className="self-end border-t border-water/25">
          {ABOUT.facts.map(({ name, value }) => (
            <div key={name} className="grid grid-cols-[7.5rem_1fr] gap-x-3 border-b border-water/25 py-2.5">
              <dt className="text-small">{name}</dt>
              <dd className={value ? '' : 'text-shuttering'}>{value ?? 'Not announced yet'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
