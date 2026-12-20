import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { useExperience } from '@/store/experience';
import { loadingProgress, useLoading } from '@/store/loading';

/** Draws the building's section line by line as the model downloads: one slab per thirteenth of the bytes. */
const STOREYS = 13;

export function LoadingScreen({ urls }: { urls: readonly string[] }) {
  const done = useExperience((s) => s.sceneReady || s.sceneError !== null);
  const progress = useLoading((s) => Math.round(loadingProgress(s.bytes, urls) * 100));
  const built = Math.floor((progress / 100) * STOREYS);

  useEffect(() => {
    document.documentElement.style.overflow = done ? '' : 'hidden';
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [done]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col justify-end bg-overcast px-5 pb-6 md:px-12 md:pb-12"
          exit={{ opacity: 0, transition: { duration: 1.1, ease: 'easeInOut' } }}
          role="progressbar"
          aria-label="Loading the building"
          aria-valuenow={progress}
        >
          <div className="flex w-40 flex-col-reverse gap-[9px]" aria-hidden>
            {Array.from({ length: STOREYS }, (_, i) => (
              <span
                key={i}
                className="h-[3px] origin-left bg-water transition-transform duration-500 ease-out motion-reduce:transition-none"
                style={{ width: i > 10 ? '74%' : '100%', marginLeft: i > 10 ? '26%' : 0, transform: `scaleX(${i < built ? 1 : 0})` }}
              />
            ))}
          </div>
          <p className="mt-8 text-body tabular-nums">
            {progress < 100 ? `Building the model, ${progress}%` : 'Setting the light'}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
