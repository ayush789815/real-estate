import { Hero } from '@/sections/hero/Hero';
import { MODELS } from '@/data/models';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

const HERO_ASSETS = [MODELS.tower.url, MODELS.site.url];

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
