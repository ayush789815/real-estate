import { useState } from 'react';
import { Link } from 'react-router';
import { FLOORS, HOMES, countAvailable, homesOn, type Home } from '@/data/homes';
import { floorPath, homePath } from '@/data/places';
import { Bay, BayKey, placeOf } from '@/ui/Front';

const DESCENDING = [...FLOORS].reverse();

const LIGHTS = [
  { id: 'any', name: 'Any light', of: 'homes', has: () => true },
  { id: 'morning', name: 'Morning sun', of: 'homes with morning sun', has: (home: Home) => home.faces.includes('east') },
  { id: 'evening', name: 'Evening sun', of: 'homes with evening sun', has: (home: Home) => home.faces.includes('west') },
] as const;

/** The whole south front as a drawing, every home a way into the explorer. */
export function EveryHome() {
  const [light, setLight] = useState<(typeof LIGHTS)[number]>(LIGHTS[0]);
  const matching = HOMES.filter(light.has);
  return (
    <section id="every-home" aria-labelledby="every-home-title" className="pointer-events-auto relative bg-overcast px-edge py-24 md:py-36 short:py-16 [&_:focus-visible]:outline-water">
      <div className="grid gap-x-16 gap-y-10 lg:grid-cols-[21rem_minmax(0,1fr)] xl:gap-x-24">
        <div>
          <h2 id="every-home-title" tabIndex={-1} className="text-chapter font-light tracking-[-0.02em] text-balance outline-none">
            Every home in the building
          </h2>
          <p className="mt-5 max-w-[46ch] text-pretty">Seen from the harbour, with each bronze bay where it really is. Choose a floor or a home to open it in 3D.</p>
          <div role="group" aria-label="Show homes with" className="mt-8 flex flex-wrap gap-2">
            {LIGHTS.map((choice) => (
              <button
                key={choice.id}
                type="button"
                aria-pressed={choice === light}
                onClick={() => setLight(choice)}
                className="h-11 cursor-pointer border border-water px-4 leading-none hover:bg-white/60 aria-pressed:bg-water aria-pressed:text-white"
              >
                {choice.name}
              </button>
            ))}
          </div>
          <p role="status" className="mt-5">
            {countAvailable(matching)} of {matching.length} {light.of} are available.
          </p>
        </div>
        <nav aria-label="Every home">
          <ol className="border-b-2 border-water">
            {DESCENDING.map((floor) => (
              <li key={floor} className="grid grid-cols-[2.25rem_1fr] items-stretch md:grid-cols-[3rem_1fr]">
                <Link to={floorPath(floor)} aria-label={`Floor ${floor}`} className="flex items-center tabular-nums hover:font-bold">
                  {floor}
                </Link>
                <ul className="relative h-10 md:h-12">
                  {homesOn(floor).map((home) => (
                    <li key={home.id} className="absolute inset-y-0" style={placeOf(home)}>
                      <HomeLink home={home} quiet={!light.has(home)} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex gap-6 text-small">
            <BayKey />
            <span className="ml-auto text-shuttering">Sample data</span>
          </div>
        </nav>
      </div>
    </section>
  );
}

function HomeLink({ home, quiet }: { home: Home; quiet: boolean }) {
  return (
    <Link
      to={homePath(home.id)}
      aria-label={`Home ${home.id}, ${home.status}`}
      className={`relative block h-full border-x border-t-2 border-x-overcast border-t-water transition-colors duration-200 hover:bg-lamp ${quiet ? '' : 'bg-white/70'}`}
    >
      <span className={`block pt-1 text-center text-small leading-none tabular-nums md:pt-1.5 ${quiet ? 'text-shuttering' : ''}`}>{home.id}</span>
      {!quiet && <Bay home={home} className="h-3.5 md:h-4" />}
    </Link>
  );
}
