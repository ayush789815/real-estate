import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Group, Object3D } from 'three';
import { apartAt, riseOf } from '@/data/buildingTour';
import { MODELS } from '@/data/models';
import { scrolled } from '@/store/scrolled';
import { useStage } from '@/store/stage';
import { SceneBoundary } from '@/three/core/SceneBoundary';
import { shadowRequest } from '@/three/core/frameClock';
import { PARTS, partState } from '@/three/materials/parts';
import { PipelineModel } from './PipelineModel';
import { findStoreys } from './TowerMotion';

/**
 * The homepage's building. It is drawn as one piece, except in the section that takes it
 * apart: there the explorer's model, the same building in storeys, stands in its place. That
 * one is fetched as someone comes near. Until it is there, or if it never comes, the
 * building simply stays whole.
 */
export function HomepageTower({ still }: { still: boolean }) {
  const approached = useStage((s) => s.approached);
  const here = useStage((s) => s.turn === 'building');
  const [ready, setReady] = useState(false);
  const inStoreys = here && ready;
  // One building goes and the other comes between two frames; the sun has to look again.
  useEffect(() => {
    shadowRequest.wanted = true;
  }, [inStoreys]);

  return (
    <>
      <group visible={!inStoreys}>
        <PipelineModel model={MODELS.tower} building />
      </group>
      {approached && (
        <SceneBoundary fallback={null} onError={() => console.warn('The storeys could not be loaded; the building stays whole')}>
          <Suspense fallback={null}>
            <Storeys shown={inStoreys} still={still} onReady={setReady} />
          </Suspense>
        </SceneBoundary>
      )}
    </>
  );
}

function Storeys({ shown, still, onReady }: { shown: boolean; still: boolean; onReady: (ready: boolean) => void }) {
  const { gl, camera, scene } = useThree();
  const group = useRef<Group>(null);
  const [root, setRoot] = useState<Object3D | null>(null);
  const storeys = useMemo(() => (root ? findStoreys(root) : null), [root]);
  const apart = useRef(0);

  // Its materials are made ready while something else covers the view, not at the moment it appears.
  useEffect(() => {
    if (!root || !group.current) return;
    let here = true;
    group.current.visible = true;
    const compiled = gl.compileAsync(group.current, camera, scene);
    group.current.visible = false;
    void compiled.then(() => here && onReady(true));
    return () => {
      here = false;
      onReady(false);
    };
  }, [root, gl, camera, scene, onReady]);

  // The explorer uses the same model, and expects to find it whole.
  useEffect(
    () => () => {
      for (const storey of storeys?.values() ?? []) storey.position.y = 0;
      for (const part of partState) part.z = 0;
    },
    [storeys],
  );

  useFrame(() => {
    if (!shown || !storeys) return;
    const wanted = apartAt(scrolled.building ?? 0);
    const now = still ? Math.round(wanted) : wanted;
    if (now === apart.current) return;
    apart.current = now;
    for (const [floor, storey] of storeys) storey.position.y = riseOf(floor, now);
    // Rooms without a storey on top of them get daylight from above.
    for (const part of partState) part.z = now;
    shadowRequest.wanted = true;
  }, -3);

  return (
    <group ref={group} visible={shown}>
      <PipelineModel model={MODELS.explorer} extension={PARTS} onModel={setRoot} />
    </group>
  );
}
