import { Suspense, lazy } from 'react';
import { useExperience } from '@/store/experience';
import { useStage } from '@/store/stage';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { SceneFallback } from '@/ui/SceneFallback';
import { ScenePaused } from '@/ui/ScenePaused';

const StageScene = lazy(() => import('@/three/scenes/StageScene'));

/**
 * The homepage's one 3D view, standing still behind the page. Sections either
 * let it show through or cover it. As tall as the window gets on phones, where
 * the browser's bars come and go, so that no strip opens up beneath it.
 */
export function Stage() {
  const wanted = useStage((s) => s.near.length > 0);
  // A page that opens further down still has to load, or the loading screen would never leave.
  const loading = useExperience((s) => !s.sceneReady);
  const setSceneError = useExperience((s) => s.setSceneError);
  return (
    <div className="fixed inset-x-0 top-0 h-lvh overflow-hidden bg-overcast text-white">
      <div className="absolute inset-0">
        <SceneBoundary fallback={<SceneFallback />} onError={() => setSceneError('download')}>
          <Suspense fallback={null}>
            <StageScene active={wanted || loading} fallback={<SceneFallback />} />
          </Suspense>
        </SceneBoundary>
      </div>
      <ScenePaused />
    </div>
  );
}
