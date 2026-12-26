import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { insidePath } from '@/data/apartments/inside';
import { findHome, homesOn, type Home } from '@/data/homes';
import { MODELS } from '@/data/models';
import { detailsPath, homePath } from '@/data/places';
import { ROOMS, canEnter, withRooms } from '@/data/rooms';
import { usePageTitle } from '@/hooks/usePageTitle';
import { NotFound } from '@/pages/NotFound';
import { Footer } from '@/sections/footer/Footer';
import { BayView } from '@/sections/residence/BayView';
import { PlanDrawing } from '@/sections/residence/PlanDrawing';
import { SimilarHomes } from '@/sections/residence/SimilarHomes';
import { SunHours } from '@/sections/residence/SunHours';
import { Header } from '@/ui/Header';
import { HomeFacts, Status } from '@/ui/HomeFacts';
import { LoadingScreen } from '@/ui/LoadingScreen';

const ASSETS = [MODELS.tower.url, MODELS.site.url];

/** Everything about one home: /homes/0603/details. The explorer's page for it is /homes/0603. */
export function HomePage() {
  const { id = '' } = useParams();
  const home = findHome(id);
  return home ? <Found home={home} /> : <NotFound />;
}

function Found({ home }: { home: Home }) {
  usePageTitle(`Home ${home.id}, view and sun hours, Oriel`);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [home.id]);

  return (
    <>
      <LoadingScreen urls={ASSETS} />
      <Header solid />
      <main>
        <BayView home={home} />
        <div className="flex flex-col gap-24 px-edge py-16 md:gap-32 md:py-28 [&_:focus-visible]:outline-water">
          <Summary home={home} />
          <SunHours home={home} />
          <PlanDrawing home={home} />
          <SimilarHomes home={home} />
        </div>
      </main>
      <Footer />
    </>
  );
}

function Summary({ home }: { home: Home }) {
  const neighbours = homesOn(home.floor).filter((h) => h.id !== home.id && h.status === 'available');
  return (
    <section aria-label="In short" className="grid gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="max-w-[40rem]">
        <p className="text-[1.5rem] leading-snug">
          <Status home={home} />, on floor {home.floor}
        </p>
        {home.status === 'sold' && neighbours.length > 0 && (
          <p className="mt-2">
            Still available on this floor:{' '}
            {neighbours.map((other, i) => (
              <span key={other.id}>
                {i > 0 && ' and '}
                <Link to={detailsPath(other.id)} className="tabular-nums underline underline-offset-4">
                  {other.id}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
        <HomeFacts home={home} />
        <p className="mt-4 text-small text-shuttering">Availability and room counts are sample data.</p>
      </div>
      <div className="lg:pt-14">
        <Link to={withRooms(homePath(home.id))} className="block bg-water px-5 py-4 text-center leading-none text-white hover:bg-bronze">
          See it in the building
        </Link>
        {canEnter(home) && (
          <>
            <Link to={withRooms(insidePath(home.id))} className="mt-2 block border border-water px-5 py-4 text-center leading-none hover:bg-water hover:text-white">
              Explore apartment
            </Link>
            {ROOMS.hasTestRooms && <p className="mt-2 text-small text-shuttering">Opens grey test rooms, not the finished interior.</p>}
          </>
        )}
      </div>
    </section>
  );
}
