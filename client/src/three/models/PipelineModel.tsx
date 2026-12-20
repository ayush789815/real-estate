import { useEffect, useMemo } from 'react';
import { statusOf, type ModelChoice } from '@/data/modelSets';
import { useExperience } from '@/store/experience';
import { markLoaded } from '@/store/loading';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { useModel } from '@/three/core/useModel';
import { prepareModel } from '@/three/materials/prepareModel';

interface Props {
  model: ModelChoice;
  /** The building itself: its file decides whether visitors are told it is a stand-in. */
  building?: boolean;
}

/** A GLB wired to the daylight rig. If it can't be loaded, the placeholder takes its place. */
export function PipelineModel({ model, building = false }: Props) {
  const { url, backup } = model;
  const shown = <Model url={url} building={building} />;
  if (!backup) return shown;
  return (
    <SceneBoundary
      fallback={<Model url={backup.url} building={building} />}
      onError={() => {
        console.warn(`${url} could not be loaded; showing ${backup.url} instead`);
        markLoaded(url);
      }}
    >
      {shown}
    </SceneBoundary>
  );
}

function Model({ url, building }: { url: string; building: boolean }) {
  const { scene } = useModel(url);
  const setModelStatus = useExperience((s) => s.setModelStatus);
  const object = useMemo(() => {
    prepareModel(scene);
    return scene;
  }, [scene]);
  useEffect(() => {
    // The flag sits on the model's root node, which some exporters wrap in a scene.
    if (building) setModelStatus(statusOf(scene.userData.status ? scene.userData : scene.children[0]?.userData));
  }, [scene, building, setModelStatus]);
  return <primitive object={object} />;
}
