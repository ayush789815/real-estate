import { useEffect, useRef, useState } from 'react';
import type { Stay } from '@/data/apartments/inside';
import type { Rect } from '@/data/apartments/plan';
import { visitor } from '@/store/visitor';

const MARGIN = 0.25;

/** An L-shaped room is several rectangles that touch; drawn with a line in the same colour, they join up. */
const path = (areas: readonly Rect[]) => areas.map(([x0, z0, x1, z1]) => `M${x0} ${z0}H${x1}V${z1}H${x0}Z`).join('');

/**
 * The approved floor plan as a map: where you are, and every room that is
 * `open` one click away. The room list says the same in words, so assistive technology
 * and the Tab key skip this.
 */
export function FloorPlan({ stay, open = () => true, onPick }: { stay: Stay; open?: (room: string) => boolean; onPick: (room: string) => void }) {
  const [pointed, setPointed] = useState<string | null>(null);
  const { plan, room: here } = stay;
  const all = plan.rooms.flatMap((r) => r.area);
  const [x0, z0, x1, z1] = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min(...all.map((a) => a[k])) - MARGIN : Math.max(...all.map((a) => a[k])) + MARGIN));
  const name = plan.rooms.find((r) => r.id === (pointed ?? here))!.name;

  return (
    <div aria-hidden className="w-52 bg-water p-4">
      {/* The same way up as the explorer and the drawing: the water is at the bottom. */}
      <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} className="block w-full">
        {plan.rooms.map((room) => (
          <path
            key={room.id}
            d={path(room.area)}
            onClick={() => open(room.id) && onPick(room.id)}
            onPointerEnter={(event) => event.pointerType !== 'touch' && open(room.id) && setPointed(room.id)}
            onPointerLeave={() => setPointed(null)}
            className={`transition-[fill] duration-200 ${open(room.id) ? 'cursor-pointer' : 'pointer-events-none'} ${
              room.id === here ? 'fill-lamp' : room.outside ? 'fill-white/15 hover:fill-white/60' : 'fill-white/40 hover:fill-white/80'
            }`}
          />
        ))}
        <You />
      </svg>
      <p className="mt-3 text-small leading-none">{name}</p>
    </div>
  );
}

/** The visitor on the plan, pointing the way they look. Moves every frame without React. */
function You() {
  const mark = useRef<SVGPathElement>(null);
  useEffect(() => {
    let frame = 0;
    const follow = () => {
      mark.current?.setAttribute('transform', `translate(${visitor.x.toFixed(2)} ${visitor.z.toFixed(2)}) rotate(${((-visitor.yaw * 180) / Math.PI).toFixed(1)})`);
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(frame);
  }, []);
  return <path ref={mark} d="M0 -.62L.42 .42L0 .2L-.42 .42Z" className="pointer-events-none fill-water stroke-white" strokeWidth={0.09} />;
}
