import { Color } from 'three';

/** Everything about the light that changes with the hour. */
export interface DaylightState {
  zenith: Color;
  horizon: Color;
  glow: Color;
  cloud: Color;
  sun: Color;
  ground: Color;
  glowPower: number;
  sunPower: number;
  skyPower: number;
  haze: number;
  lamps: number;
  exposure: number;
}

type Frame = { hour: number } & { [K in keyof DaylightState]: DaylightState[K] extends Color ? string : number };

const FRAMES: Frame[] = [
  { hour: 6.5, zenith: '#3f6fa3', horizon: '#e2b3a0', glow: '#ff8f5c', cloud: '#f2b09a', sun: '#ff9355', ground: '#4a5054', glowPower: 1.1, sunPower: 2, skyPower: 0.72, haze: 1.3, lamps: 0.34, exposure: 1.05 },
  { hour: 7.3, zenith: '#3f78b2', horizon: '#f0cdae', glow: '#ffb070', cloud: '#ffdcc0', sun: '#ffb070', ground: '#75736a', glowPower: 1, sunPower: 4.4, skyPower: 0.86, haze: 1.3, lamps: 0.12, exposure: 0.98 },
  { hour: 9, zenith: '#2a6db0', horizon: '#d3dfe4', glow: '#ffdfb8', cloud: '#fff6ec', sun: '#ffdfb4', ground: '#8b8a7e', glowPower: 0.5, sunPower: 5.4, skyPower: 0.95, haze: 0.7, lamps: 0, exposure: 0.92 },
  { hour: 12, zenith: '#1f62a6', horizon: '#bcd6e6', glow: '#fff0dc', cloud: '#ffffff', sun: '#fff0da', ground: '#99978a', glowPower: 0.35, sunPower: 6, skyPower: 1, haze: 0.5, lamps: 0, exposure: 0.88 },
  { hour: 15, zenith: '#2b6aa6', horizon: '#d6dcd2', glow: '#ffe0b0', cloud: '#fff6e6', sun: '#ffdca8', ground: '#938d7c', glowPower: 0.6, sunPower: 5.8, skyPower: 0.95, haze: 0.6, lamps: 0, exposure: 0.9 },
  { hour: 16.5, zenith: '#3c6ba0', horizon: '#f3c894', glow: '#ffa755', cloud: '#ffd6a6', sun: '#ffa95c', ground: '#85735c', glowPower: 1.1, sunPower: 5.4, skyPower: 0.86, haze: 0.9, lamps: 0.06, exposure: 0.95 },
  { hour: 17.25, zenith: '#355a92', horizon: '#f2a27c', glow: '#ff7c3e', cloud: '#ff9f7c', sun: '#ff7f3c', ground: '#5e5552', glowPower: 1.3, sunPower: 2.6, skyPower: 0.72, haze: 1, lamps: 0.42, exposure: 1.05 },
  { hour: 17.75, zenith: '#22488a', horizon: '#d08c8c', glow: '#f07a56', cloud: '#b97a92', sun: '#ff7a45', ground: '#343e4c', glowPower: 0.8, sunPower: 0, skyPower: 0.5, haze: 1, lamps: 0.85, exposure: 1.12 },
  { hour: 18.25, zenith: '#16336e', horizon: '#7486b4', glow: '#c07a78', cloud: '#5d6a9c', sun: '#7a8fc0', ground: '#1d2836', glowPower: 0.5, sunPower: 0, skyPower: 0.4, haze: 0.9, lamps: 1, exposure: 1.15 },
];

/** Overall camera exposure. AgX holds highlights back, so it wants a generous one. */
const EXPOSURE = 2.1;

const COLOR_KEYS = ['zenith', 'horizon', 'glow', 'cloud', 'sun', 'ground'] as const;
const NUMBER_KEYS = ['glowPower', 'sunPower', 'skyPower', 'haze', 'lamps', 'exposure'] as const;

const parse = (frame: Frame) => {
  const colors = Object.fromEntries(COLOR_KEYS.map((k) => [k, new Color(frame[k])])) as Record<(typeof COLOR_KEYS)[number], Color>;
  const numbers = Object.fromEntries(NUMBER_KEYS.map((k) => [k, frame[k]])) as Record<(typeof NUMBER_KEYS)[number], number>;
  numbers.exposure *= EXPOSURE;
  return { hour: frame.hour, ...colors, ...numbers };
};
const PARSED = FRAMES.map(parse);

export function createDaylightState(): DaylightState {
  const { hour: _hour, ...first } = parse(FRAMES[0]);
  return first;
}

/** Writes the light at `hour` into `target`. */
export function sampleDaylight(hour: number, target: DaylightState): DaylightState {
  let i = 0;
  while (i < PARSED.length - 2 && hour > PARSED[i + 1].hour) i++;
  const a = PARSED[i];
  const b = PARSED[i + 1];
  const t = Math.min(1, Math.max(0, (hour - a.hour) / (b.hour - a.hour)));
  for (const key of COLOR_KEYS) target[key].lerpColors(a[key], b[key], t);
  for (const key of NUMBER_KEYS) target[key] = a[key] + (b[key] - a[key]) * t;
  return target;
}
