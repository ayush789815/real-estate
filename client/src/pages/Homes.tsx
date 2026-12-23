import { useEffect, useMemo } from 'react';
import { useParams } from 'react-router';
import { parseStay, roomName, type Stay } from '@/data/apartments/inside';
import { MODELS } from '@/data/models';
import { parsePlace, type Place } from '@/data/places';
import { ROOMS, ROOMS_STATUS, canEnter } from '@/data/rooms';
import { usePageTitle } from '@/hooks/usePageTitle';
import { NotFound } from '@/pages/NotFound';
import { Explorer } from '@/sections/explorer/Explorer';
import { useInterior } from '@/store/interior';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

const ASSETS = [MODELS.explorer.url, MODELS.site.url];

/** Reads /homes, /homes/floor-6, /homes/0603, /homes/0603/inside/kitchen and /homes/0603/tour/kitchen. */
function usePlace(): { place: Place; stay: Stay | null } | null {
  const { place: segment, mode, room } = useParams();
  return useMemo(() => {
    const place = parsePlace(segment);
    if (!place) return null;
    if (!mode) return { place, stay: null };
    if ((mode !== 'inside' && mode !== 'tour') || !place.home || !canEnter(place.home)) return null;
    const stay = parseStay(place.home, room, mode === 'tour');
    return stay && { place, stay };
  }, [segment, mode, room]);
}

export function Homes() {
  const found = usePlace();
  return found ? <ExplorerPage {...found} /> : <NotFound />;
}

function ExplorerPage({ place, stay }: { place: Place; stay: Stay | null }) {
  const indoors = useInterior((s) => s.shown !== null);
  const name = place.home ? `Home ${place.home.id}` : place.floor ? `Floor ${place.floor}` : 'Choose a home';
  usePageTitle(`${stay ? `${roomName(stay)}, ${stay.tour ? 'guided tour, ' : ''}${name.toLowerCase()}` : name}, Oriel`);

  // Arriving from far down the homepage would otherwise leave the page part-scrolled.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <>
      {stay && !ROOMS.open && <meta name="robots" content="noindex" />}
      <LoadingScreen urls={ASSETS} />
      <Header rooms={indoors ? ROOMS_STATUS : undefined} beside={!indoors} />
      <main>
        <Explorer place={place} stay={stay} />
      </main>
    </>
  );
}
