import { planOf } from '@/data/apartments/inside';
import { roomSize, type Rect } from '@/data/apartments/plan';
import type { Home } from '@/data/homes';

const MARGIN = 0.4;
const box = ([x0, z0, x1, z1]: Rect) => `M${x0} ${z0}H${x1}V${z1}H${x0}Z`;
const all = (rects: readonly Rect[]) => rects.map(box).join('');

/** Where a room's number goes: the middle of its largest part. */
const middle = (area: readonly Rect[]) => {
  const [x0, z0, x1, z1] = [...area].sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0];
  return { x: (x0 + x1) / 2, y: (z0 + z1) / 2 };
};

/** The layout of a home, for those that have one. The list says in words what the drawing shows. */
export function PlanDrawing({ home }: { home: Home }) {
  const plan = planOf(home);
  return (
    <section aria-labelledby="plan-title">
      <h2 id="plan-title" className="text-[2.25rem] leading-tight font-light tracking-[-0.01em]">
        Floor plan
      </h2>
      {plan ? <Drawing plan={plan} /> : <p className="mt-3 max-w-[60ch] text-pretty">There is no floor plan for this home yet.</p>}
    </section>
  );
}

export function Drawing({ plan }: { plan: NonNullable<ReturnType<typeof planOf>> }) {
  const edges = [...plan.walls, ...plan.railings, ...plan.glass];
  const [x0, z0] = [0, 1].map((k) => Math.min(...edges.map((e) => e[k])) - MARGIN);
  const [x1, z1] = [2, 3].map((k) => Math.max(...edges.map((e) => e[k])) + MARGIN);
  const doors = plan.doorways.filter((d) => d.kind !== 'open').map((d) => d.gap);
  return (
    <>
      <p className="mt-3 max-w-[60ch] text-pretty">
        A suggested layout, not an architect’s drawing. North is at the top and the harbour at the bottom.
      </p>
      <div className="mt-10 grid items-start gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
        <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} className="block w-full" aria-hidden>
          <path d={all(plan.rooms.filter((r) => r.outside).flatMap((r) => r.area))} className="fill-white/35" />
          {/* Lines in the same colour join the parts of a room, and reach under the walls. */}
          <path d={all(plan.rooms.filter((r) => !r.outside).flatMap((r) => r.area))} className="fill-white stroke-white" strokeWidth="0.12" />
          <path d={all(plan.walls)} className="fill-water" />
          <path d={all(doors)} className="fill-white" />
          <path d={all(plan.glass)} className="fill-white stroke-water" strokeWidth="0.04" />
          <path d={all(plan.railings)} className="fill-water" />
          {plan.rooms.map((room, i) => (
            <text key={room.id} {...middle(room.area)} textAnchor="middle" dominantBaseline="central" className="fill-water text-[0.62px] tabular-nums">
              {i + 1}
            </text>
          ))}
        </svg>
        <ol className="border-t border-water/25 sm:columns-2 sm:gap-x-10">
          {plan.rooms.map((room, i) => (
            <li key={room.id} className="flex break-inside-avoid gap-3 border-b border-water/25 py-2">
              <span aria-hidden className="w-6 shrink-0 tabular-nums">{i + 1}</span>
              <span className="flex-1">{room.name}</span>
              <span className="tabular-nums">{roomSize(room).toFixed(1)} m²</span>
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
