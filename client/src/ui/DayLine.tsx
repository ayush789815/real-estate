import { halfDay, sunElevation, DECLINATION, LATITUDE } from '@/data/sunPath';

const WIDTH = 320;
const HORIZON = 74;
/** The same scale for every season, so a short winter day looks like one. */
const [FROM, TO] = [4, 20];
const HIGHEST = Math.PI / 2 - LATITUDE + (23.44 * Math.PI) / 180;

const xAt = (hour: number) => ((hour - FROM) / (TO - FROM)) * WIDTH;
const yAt = (hour: number, declination: number) => HORIZON - (sunElevation(hour, declination) / HIGHEST) * (HORIZON - 9);
const arc = (from: number, to: number, declination: number) =>
  Array.from({ length: 41 }, (_, i) => {
    const hour = from + ((to - from) * i) / 40;
    return `${i ? 'L' : 'M'}${xAt(hour).toFixed(1)} ${yAt(hour, declination).toFixed(1)}`;
  }).join('');

interface Props {
  declination?: number;
  /** Hours of direct sun: a bar below the horizon for each side of a home. */
  spans?: readonly (readonly [from: number, to: number])[];
  /** Draws the sun where it stands at this hour. */
  hour?: number;
}

/** A day as a line: the sun's height from sunrise to sunset. The words beside it say the same. */
export function DayLine({ declination = DECLINATION, spans = [], hour }: Props) {
  const day = halfDay(declination);
  return (
    <svg viewBox={`-8 0 ${WIDTH + 16} ${HORIZON + 6 + spans.length * 11}`} className="block w-full overflow-visible" aria-hidden>
      <path d={arc(12 - day, 12 + day, declination)} fill="none" stroke="currentColor" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      <line x1="0" x2={WIDTH} y1={HORIZON} y2={HORIZON} stroke="currentColor" strokeOpacity="0.45" vectorEffect="non-scaling-stroke" />
      {spans.map(([from, to], i) => (
        <rect key={i} x={xAt(from)} width={xAt(to) - xAt(from)} y={HORIZON + 7 + i * 11} height="5" className="fill-bronze" />
      ))}
      {hour !== undefined && <circle cx={xAt(hour)} cy={yAt(hour, declination)} r="8" className="fill-lamp stroke-water" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
