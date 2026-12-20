import { useEffect, useRef } from 'react';
import type { StoreApi } from 'zustand';
import { DAY, hourAt } from '@/store/heroTimeline';
import { SUNRISE, SUNSET, sunElevation } from '@/data/sunPath';

const WIDTH = 320;
const HEIGHT = 84;
const HORIZON = 62;
const PEAK = sunElevation(12);

const xAt = (hour: number) => ((hour - DAY.start) / (DAY.end - DAY.start)) * WIDTH;
const yAt = (hour: number) => HORIZON - (sunElevation(hour) / PEAK) * (HORIZON - 8);

const ARC = Array.from({ length: 61 }, (_, i) => {
  const hour = hourAt(i / 60);
  return `${i ? 'L' : 'M'}${xAt(hour).toFixed(1)} ${yAt(hour).toFixed(1)}`;
}).join(' ');

export function formatHour(hour: number): string {
  const minutes = Math.round(hour * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** What a screen reader says for the slider: the hour and what the light is doing. */
function describeHour(hour: number): string {
  const light =
    hour < 8 ? 'early light' : hour < 12 ? 'morning sun' : hour < 16 ? 'afternoon sun' : hour < SUNSET ? 'low evening sun' : 'after sunset';
  return `${formatHour(hour)}, ${light}`;
}

interface Props {
  /** Holds how far through the day the scene is, 0 to 1. */
  store: Pick<StoreApi<{ progress: number }>, 'getState' | 'subscribe'>;
  onSeek: (progress: number) => void;
}

/**
 * The sun's real path for the day, drawn from the same maths that lights the
 * scene. Drag it to choose an hour.
 */
export function DayTrack({ store, onSeek }: Props) {
  const sun = useRef<SVGGElement>(null);
  const time = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const draw = (progress: number) => {
      const hour = hourAt(progress);
      sun.current?.setAttribute('transform', `translate(${xAt(hour)} ${yAt(hour)})`);
      sun.current?.setAttribute('data-up', String(hour > SUNRISE && hour < SUNSET));
      if (time.current) time.current.textContent = formatHour(hour);
      if (input.current) {
        input.current.value = String(progress);
        input.current.setAttribute('aria-valuetext', describeHour(hour));
      }
    };
    draw(store.getState().progress);
    return store.subscribe((s) => draw(s.progress));
  }, [store]);

  return (
    <div className="pointer-events-auto">
      <div className="flex items-end gap-5 side:block">
        {/* The slider speaks the time. An <output> here would announce every scrolled minute. */}
        <p ref={time} aria-hidden className="w-[4.2rem] shrink-0 text-[1.75rem] leading-none tabular-nums side:mb-3 side:w-auto side:text-right" />
        <div className="relative flex-1 rounded-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-lamp">
          <svg viewBox={`-8 0 ${WIDTH + 16} ${HEIGHT}`} className="block w-full overflow-visible" aria-hidden>
            <path d={ARC} fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <line x1="0" x2={WIDTH} y1={HORIZON} y2={HORIZON} stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <g ref={sun} className="group">
              <circle r="7" className="fill-lamp stroke-lamp group-data-[up=false]:fill-transparent" strokeWidth="1.5" />
            </g>
            <g className="hidden fill-current text-[15px] lg:block">
              <text x={xAt(SUNRISE)} y={HORIZON + 20}>Sunrise {formatHour(SUNRISE)}</text>
              <text x={xAt(SUNSET)} y={HORIZON + 20} textAnchor="end">Sunset {formatHour(SUNSET)}</text>
            </g>
          </svg>
          <input
            ref={input}
            type="range"
            min={0}
            max={1}
            step={0.005}
            defaultValue={0}
            aria-label="Time of day"
            onChange={(event) => onSeek(event.currentTarget.valueAsNumber)}
            className="absolute inset-0 h-full w-full cursor-ew-resize touch-none opacity-0"
          />
        </div>
      </div>
    </div>
  );
}
