import { useEffect, useRef, type PointerEvent } from 'react';
import { stick } from '@/store/visitor';

/** How far the knob travels, in pixels. */
const THROW = 34;

/**
 * A thumb stick for walking on touch screens, while the other thumb looks
 * around. The Rooms list goes to the same places without it.
 */
export function MoveStick() {
  const knob = useRef<HTMLSpanElement>(null);
  const thumb = useRef<number | null>(null);
  const move = (x: number, y: number) => {
    const length = Math.hypot(x, y);
    const scale = length > THROW ? THROW / length : 1;
    knob.current!.style.transform = `translate(${x * scale}px, ${y * scale}px)`;
    // A small dead zone, so a resting thumb stands still.
    const push = length < 5 ? 0 : 1 / THROW;
    [stick.x, stick.y] = [x * scale * push, -y * scale * push];
  };
  useEffect(
    () => () => {
      [stick.x, stick.y] = [0, 0];
    },
    [],
  );

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    if (thumb.current !== event.pointerId) return;
    const area = event.currentTarget.getBoundingClientRect();
    move(event.clientX - area.left - area.width / 2, event.clientY - area.top - area.height / 2);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (thumb.current !== event.pointerId) return;
    thumb.current = null;
    move(0, 0);
  };
  return (
    <div
      aria-hidden
      className="grid size-28 touch-none place-items-center rounded-full border border-white/70 bg-water/45 select-none short:size-24"
      onPointerDown={(event) => {
        if (thumb.current !== null) return;
        thumb.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event);
      }}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span ref={knob} className="size-12 rounded-full bg-white" />
    </div>
  );
}
