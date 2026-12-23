import { useEffect, useMemo } from 'react';
import { statusOf, type ModelChoice } from '@/data/modelSets';
import { useExperience } from '@/store/experience';
import { markLoaded } from '@/store/loading';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { clusterInstances, thinInstances } from '@/three/core/clusters';
import { QUALITY } from '@/three/core/quality';
import { useModel } from '@/three/core/useModel';
import { prepareModel, type Extension } from '@/three/materials/prepareModel';
import type { Material, Object3D } from 'three';
import { roleOf } from '@/data/materialRoles';

interface Props {
  model: ModelChoice;
  /** The building itself: its file decides whether visitors are told it is a stand-in. */
  building?: boolean;
  extension?: Extension;
  /** Called with the model once it is in the scene, and with null when it leaves. Keep it stable. */
  onModel?: (model: Object3D | null) => void;
}

/** A GLB wired to the daylight rig. If it can't be loaded, the placeholder takes its place. */
export function PipelineModel({ model, ...rest }: Props) {
  const { url, backup } = model;
  const shown = <Model url={url} {...rest} />;
  if (!backup) return shown;
  return (
    <SceneBoundary
      fallback={<Model url={backup.url} {...rest} />}
      onError={() => {
        console.warn(`${url} could not be loaded; showing ${backup.url} instead`);
        markLoaded(url);
      }}
    >
      {shown}
    </SceneBoundary>
  );
}

function Model({ url, building = false, extension, onModel }: Omit<Props, 'model'> & { url: string }) {
  const { scene } = useModel(url);
  const setModelStatus = useExperience((s) => s.setModelStatus);
  const object = useMemo(() => {
    prepareModel(scene, extension);
    clusterInstances(scene);
    scene.userData.outdoors = true;
    return scene;
  }, [scene, extension]);
  const { grass } = QUALITY[useExperience((s) => s.quality)];
  useEffect(() => thinInstances(object, grass, (mesh) => roleOf((mesh.material as Material).name) === 'grass'), [object, grass]);
  useEffect(() => {
    // The flag sits on the model's root node, which some exporters wrap in a scene.
    if (building) setModelStatus(statusOf(scene.userData.status ? scene.userData : scene.children[0]?.userData));
  }, [scene, building, setModelStatus]);
  useEffect(() => {
    onModel?.(object);
    return () => onModel?.(null);
  }, [object, onModel]);
  return <primitive object={object} />;
}
