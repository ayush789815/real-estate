import { Hero } from '@/sections/hero/Hero';
import { MODEL_URLS } from '@/data/models';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

const HERO_ASSETS = [MODEL_URLS.towerHero, MODEL_URLS.site];

export function Home() {
  return (
    <>
      <LoadingScreen urls={HERO_ASSETS} />
      <Header />
      <main>
        <Hero />
      </main>
    </>
  );
}
