import { Hero } from '@/sections/hero/Hero';
import { HERO_MODELS } from '@/data/models';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

const HERO_ASSETS = [HERO_MODELS.tower.url, HERO_MODELS.site.url];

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
