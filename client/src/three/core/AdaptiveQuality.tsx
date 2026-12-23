import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { useExperience } from '@/store/experience';
import { pinnedQuality } from './quality';
import { QualityGovernor } from './qualityGovernor';

/** Measures real frame times and moves along the device's quality ladder. */
export function AdaptiveQuality({ active }: { active: boolean }) {
  const ladder = useExperience((s) => s.ladder);
  const setLevel = useExperience((s) => s.setLevel);
  const ready = useExperience((s) => s.sceneReady);
  // Another page's scene may have found this device's level already.
  const governor = useMemo(() => new QualityGovernor(ladder.length, {}, useExperience.getState().level), [ladder]);
  const last = useRef(0);
  // Also waits out a lost graphics context and the work of rebuilding after it.
  const steady = useExperience((s) => s.lightReady && s.sceneError === null);
  const running = active && ready && steady && pinnedQuality() === null;

  useEffect(() => {
    governor.pause();
    last.current = 0;
  }, [governor, running]);

  useFrame(() => {
    if (!running) return;
    const now = performance.now();
    if (last.current) {
      const level = governor.frame(now - last.current);
      if (level !== null) setLevel(level);
    }
    last.current = now;
  });
  return null;
}
