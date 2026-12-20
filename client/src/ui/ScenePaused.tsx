import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useExperience } from '@/store/experience';

/** Most interruptions last a moment; only offer a reload when this one hasn't. */
const OFFER_RELOAD_MS = 6000;

/** Covers the empty canvas while the browser has taken the graphics context away. */
export function ScenePaused() {
  const paused = useExperience((s) => s.sceneError === 'paused');
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (!paused) return;
    const timer = window.setTimeout(() => setStuck(true), OFFER_RELOAD_MS);
    return () => {
      window.clearTimeout(timer);
      setStuck(false);
    };
  }, [paused]);

  return (
    <div role="status">
      <AnimatePresence>
        {paused && (
          <motion.div
            className="absolute inset-0 bg-water px-5 pt-28 md:px-12 short:pt-20"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.6, delay: 0.25 } }}
          >
            <p className="text-[1.5rem] leading-snug">The 3D view is paused</p>
            <p className="mt-3 max-w-[44ch] text-body">
              Your device needed its graphics memory. The view comes back by itself.
            </p>
            {stuck && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="relative z-10 mt-5 cursor-pointer bg-white px-5 py-3 text-body leading-none text-water hover:bg-lamp"
              >
                Reload the page
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
