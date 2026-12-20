import { useMemo } from 'react';
import { useModel } from '@/three/core/useModel';
import { prepareModel } from '@/three/materials/prepareModel';

/** A GLB from the asset pipeline, wired to the daylight rig. */
export function PipelineModel({ url }: { url: string }) {
  const { scene } = useModel(url);
  const object = useMemo(() => {
    prepareModel(scene);
    return scene;
  }, [scene]);
  return <primitive object={object} />;
}
