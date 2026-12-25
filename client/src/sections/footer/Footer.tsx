import { Link } from 'react-router';
import { DEVELOPMENT } from '@/data/hero';
import { HOMES, countAvailable } from '@/data/homes';
import { MENU, TOP_PATH } from '@/data/page';
import { BUILDING_PATH } from '@/data/places';
import { useExperience } from '@/store/experience';
import { MenuLink } from '@/ui/Menu';

/** The end of the homepage: the next thing to do, and what on this site isn't real. */
export function Footer() {
  const status = useExperience((s) => s.modelStatus);
  return (
    <footer className="relative bg-water px-edge pt-20 pb-10 text-white md:pt-28 md:pb-14 short:pt-12">
      <div className="grid gap-y-14 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-16">
        <div>
          <p className="max-w-[18ch] text-chapter font-light tracking-[-0.02em] text-balance">
            {countAvailable(HOMES)} of {HOMES.length} homes are available
          </p>
          <Link to={BUILDING_PATH} className="mt-8 inline-block bg-white px-5 py-4 leading-none text-water hover:bg-lamp">
            Choose a home
          </Link>
        </div>
        <nav aria-label="Footer" className="lg:justify-self-end">
          <ul className="flex flex-wrap gap-x-7 gap-y-2 lg:block lg:space-y-2">
            {MENU.map((entry) => (
              <li key={entry.to}>
                <MenuLink entry={entry} className="inline-block py-1 underline underline-offset-4" />
              </li>
            ))}
            <li>
              <Link to={TOP_PATH} className="inline-block py-1 underline underline-offset-4">
                Back to the top
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <p className="mt-16 max-w-[68ch] text-small text-pretty text-white/80 md:mt-24 short:mt-12">
        {DEVELOPMENT.standing}
        {status !== 'approved' && ' The building shown is a stand-in for an architect’s model.'}
      </p>
    </footer>
  );
}
