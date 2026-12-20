import { useEffect, useMemo } from 'react';
import { useParams } from 'react-router';
import { MODELS } from '@/data/models';
import { parsePlace, type Place } from '@/data/places';
import { usePageTitle } from '@/hooks/usePageTitle';
import { NotFound } from '@/pages/NotFound';
import { Explorer } from '@/sections/explorer/Explorer';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

const ASSETS = [MODELS.explorer.url, MODELS.site.url];

export function Homes() {
  const { place: segment } = useParams();
  const place = useMemo(() => parsePlace(segment), [segment]);
  return place ? <ExplorerPage place={place} /> : <NotFound />;
}

function ExplorerPage({ place }: { place: Place }) {
  const name = place.home ? `Home ${place.home.id}` : place.floor ? `Floor ${place.floor}` : 'Choose a home';
  usePageTitle(`${name}, Oriel`);

  // Arriving from far down the homepage would otherwise leave the page part-scrolled.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <>
      <LoadingScreen urls={ASSETS} />
      <Header />
      <main>
        <Explorer place={place} />
      </main>
    </>
  );
}
