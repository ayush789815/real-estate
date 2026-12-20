import { motion } from 'framer-motion';
import { CHAPTERS, DEVELOPMENT } from '@/data/hero';
import { useExperience } from '@/store/experience';
import { useHeroTimeline } from '@/store/heroTimeline';

const TITLE_END = 0.13;

function currentChapter(progress: number): string | null {
  if (progress < TITLE_END) return 'title';
  return CHAPTERS.find((c) => progress >= c.from && progress < c.to)?.id ?? null;
}

/** The arriving words wait for the leaving ones, so two texts never show at once. */
const fade = {
  shown: { opacity: 1, transition: { duration: 0.7, delay: 0.3, ease: 'easeOut' } },
  gone: { opacity: 0, transition: { duration: 0.3 } },
} as const;

/**
 * Every passage is always in the document, in reading order. Scrolling only
 * changes which one is *visible* (opacity, never display or aria-hidden), so
 * screen readers, search engines and find-in-page get the whole text.
 * They share one grid cell, which is as tall as the longest of them.
 */
export function HeroCopy() {
  const chapter = useHeroTimeline((s) => currentChapter(s.progress));
  const ready = useExperience((s) => s.sceneReady || s.sceneError !== null);

  return (
    <div className="pointer-events-none grid items-end side:pb-2">
      <motion.div className="[grid-area:1/1]" variants={fade} initial={false} animate={chapter === 'title' ? 'shown' : 'gone'}>
        <h1
          id="hero-title"
          className="-ml-[0.04em] overflow-hidden pt-[0.14em] pb-[0.05em] text-title font-light tracking-[-0.045em]"
        >
          <motion.span
            className="block"
            initial={{ y: '105%' }}
            animate={{ y: ready ? 0 : '105%' }}
            transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
          >
            {DEVELOPMENT.name}
          </motion.span>
        </h1>
        <motion.p
          className="mt-5 max-w-[30ch] text-[1.375rem] leading-snug text-balance md:mt-7 lg:text-[1.625rem] short:mt-3 short:text-body"
          initial={{ opacity: 0 }}
          animate={{ opacity: ready ? 1 : 0 }}
          transition={{ duration: 1, delay: 0.9 }}
        >
          {DEVELOPMENT.summary}
        </motion.p>
      </motion.div>
      {CHAPTERS.map((c) => (
        <motion.div
          key={c.id}
          className="max-w-xl [grid-area:1/1]"
          variants={fade}
          initial={false}
          animate={chapter === c.id ? 'shown' : 'gone'}
        >
          <h2 className="max-w-[16ch] text-chapter font-light tracking-[-0.02em] text-balance">{c.heading}</h2>
          <p className="mt-4 max-w-[46ch] text-body text-pretty md:mt-6 short:mt-3">{c.body}</p>
        </motion.div>
      ))}
    </div>
  );
}
