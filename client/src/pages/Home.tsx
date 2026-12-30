import type { ComponentType } from 'react';
import { MODELS } from '@/data/models';
import { OUTLINE, SECTIONS } from '@/data/page';
import { SHOW_HOME } from '@/data/rooms';
import type { SectionId } from '@/data/sections';
import { useSectionLinks } from '@/hooks/useSectionLinks';
import { Footer } from '@/sections/footer/Footer';
import { Hero } from '@/sections/hero/Hero';
import { About } from '@/sections/about/About';
import { Inside } from '@/sections/building/Inside';
import { SharedPlaces } from '@/sections/building/SharedPlaces';
import { TheBuilding } from '@/sections/building/TheBuilding';
import { ByLight } from '@/sections/homes/ByLight';
import { EveryHome } from '@/sections/homes/EveryHome';
import { PlannedSection } from '@/sections/stage/PlannedSection';
import { Stage } from '@/sections/stage/Stage';
import { useStage } from '@/store/stage';
import { Header } from '@/ui/Header';
import { LoadingScreen } from '@/ui/LoadingScreen';

/** What the hero needs. Later sections fetch their own as the visitor gets near. */
const HERO_ASSETS = [MODELS.tower.url, MODELS.site.url];

const BUILT: Partial<Record<SectionId, ComponentType>> = {
  hero: Hero,
  light: ByLight,
  'every-home': EveryHome,
  building: TheBuilding,
  ...(SHOW_HOME && { inside: Inside }),
  shared: SharedPlaces,
  about: About,
};

const PageHeader = () => <Header solid={useStage((s) => s.top !== 'hero')} />;

export function Home() {
  useSectionLinks();
  return (
    <>
      {OUTLINE && <meta name="robots" content="noindex" />}
      <LoadingScreen urls={HERO_ASSETS} />
      <PageHeader />
      <Stage />
      {/* Lets the pointer through to the 3D view. Sections that cover it take the pointer back. */}
      <main className="pointer-events-none relative">
        {SECTIONS.map((section) => {
          const Built = BUILT[section.id];
          return Built ? <Built key={section.id} /> : <PlannedSection key={section.id} section={section} />;
        })}
      </main>
      <Footer />
    </>
  );
}
