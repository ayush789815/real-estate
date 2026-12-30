import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, MeshBasicMaterial, type Group } from 'three';
import { BUILDING as B, floorY } from '@/data/building';
import { FEATURED, HOLDS } from '@/data/featured';
import type { Home } from '@/data/homes';
import { scrolled } from '@/store/scrolled';
import { useStage } from '@/store/stage';

/** Thickness of the frame in metres. */
const BAR = 0.13;
/** A glazed corner's balcony runs round the side of the building: this far out, and back to here. */
const CORNER = { out: 1.32, to: 3.28 };
/** The site's lamp colour, stronger: the grading takes colour out of anything this bright. */
const LAMP = new Color(1.5, 0.72, 0.12);
/** How much scrolling it takes to appear, as a share of the section. */
const FADE = 0.06;

/** A frame around the home that is being described, so that it can be told from its neighbours. */
export function HomeFrames() {
  return FEATURED.map(({ home }, i) => <HomeFrame key={home.id} home={home} hold={HOLDS[i]} />);
}

function HomeFrame({ home, hold: [from, to] }: { home: Home; hold: readonly [number, number] }) {
  const group = useRef<Group>(null);
  const material = useMemo(() => new MeshBasicMaterial({ color: LAMP, transparent: true, fog: false }), []);
  useEffect(() => () => material.dispose(), [material]);
  const bars = useMemo(() => barsAround(home), [home]);

  useFrame(() => {
    const p = scrolled.light ?? 0;
    const away = Math.max(from - p, p - to, 0);
    const shown = useStage.getState().turn === 'light' ? Math.max(0, 1 - away / FADE) : 0;
    material.opacity = shown;
    if (group.current) group.current.visible = shown > 0;
  });

  return (
    <group ref={group} visible={false}>
      {bars.map(({ at, size }, i) => (
        <mesh key={i} position={at} material={material}>
          <boxGeometry args={size} />
        </mesh>
      ))}
    </group>
  );
}

interface Bar {
  at: [number, number, number];
  size: [number, number, number];
}

/** Along the edges of the home's own floor and ceiling, round the corner where its balcony goes round. */
function barsAround(home: Home): Bar[] {
  const y0 = floorY(home.floor) - B.slab / 2;
  const height = B.floorHeight;
  const y = y0 + height / 2;
  const front = B.front + B.balconyDepth + BAR / 2;
  const west = home.faces.includes('west') && home.terrace === 0;
  const east = home.faces.includes('east');
  const x0 = home.x0 - (west ? CORNER.out : 0);
  const x1 = home.x1 + (east ? CORNER.out : 0);
  const across = (at: number): Bar => ({ at: [(x0 + x1) / 2, at, front], size: [x1 - x0 + BAR, BAR, BAR] });
  const post = (x: number, z: number): Bar => ({ at: [x, y, z], size: [BAR, height, BAR] });
  const back = (x: number): Bar[] => [
    ...[y0, y0 + height].map((at): Bar => ({ at: [x, at, (front + CORNER.to) / 2], size: [BAR, BAR, front - CORNER.to] })),
    post(x, CORNER.to),
  ];
  return [across(y0), across(y0 + height), ...(west ? back(x0) : [post(x0, front)]), ...(east ? back(x1) : [post(x1, front)])];
}
