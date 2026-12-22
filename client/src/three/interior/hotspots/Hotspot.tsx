import { Html } from '@react-three/drei';
import type { RefObject } from 'react';
import { useDetails } from '@/store/details';
import type { Spot } from './SpotField';

/** Which markers to show right now, written every frame by `Hotspots`. */
export type Shown = RefObject<Map<string, HTMLElement>>;

/**
 * The marker of one thing that can be opened: a dot, with its name while someone
 * points at it. Only for the eye: clicks go through to the 3D view, which works
 * out what was meant, and the Details list says the same to everyone else.
 */
export function Hotspot({ spot, markers }: { spot: Spot; markers: Shown }) {
  const { id, name } = spot.detail;
  const open = useDetails((s) => s.open === id);
  const pointed = useDetails((s) => s.pointed === id);
  return (
    <Html position={spot.marker} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
      <div
        ref={(element) => {
          if (element) markers.current.set(id, element);
          else markers.current.delete(id);
        }}
        className="relative grid size-6 place-items-center opacity-0 transition-opacity duration-200 data-shown:opacity-100"
      >
        <span className={`block rounded-full border-2 border-water transition-[width,height,background-color] duration-150 ${open || pointed ? 'size-6 bg-lamp' : 'size-4 bg-white'}`} />
        {pointed && !open && <span className="absolute bottom-full mb-2 bg-water px-3 py-2 text-small leading-none whitespace-nowrap text-white">{name}</span>}
      </div>
    </Html>
  );
}
