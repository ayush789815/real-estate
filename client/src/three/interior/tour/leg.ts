import { BODY, isClear, nearest, onFloor, type Ground } from '../walk/collision.ts';
import { route } from '../walk/route.ts';

/** Where the camera is and which way it looks, in metres and radians. */
export interface Pose {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
}

/** A smooth way from one place to another: a pose for every `TICK` at full speed, which never breaks a limit. */
export interface Leg {
  poses: readonly Pose[];
  seconds: number;
}

/** Comfort limits: metres per second, and radians per second of turning. */
export const SPEED = 1;
export const TURNING = (35 * Math.PI) / 180;

/** Distance between points while finding the way, and on the finished one. */
const STEP = 0.08;
const FINE = 0.02;
/** Seconds between the poses of a leg, and how many of them a change of turning is spread over. */
const TICK = 1 / 30;
const EASE_TURN = 12;
/** The camera keeps this far from things where there is room. */
const ROOMY = 0.6;
/** And never comes closer than this. */
const MARGIN = BODY + 0.02;
/** While travelling, look towards where the path is this many metres on. */
const AHEAD = 1.8;
/** Metres over which the view turns away from one stop and towards the next. */
const TURN_OVER = 2.6;

type Point = [x: number, z: number];

export const turnBetween = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/** Points at even distances along a line with corners. Both ends are kept. */
function evenly(points: readonly (readonly [number, number])[], step: number): Point[] {
  const far = [0];
  for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const count = Math.max(2, Math.ceil(far.at(-1)! / step) + 1);
  const out: Point[] = [];
  for (let i = 0, k = 0; i < count; i++) {
    const at = (far.at(-1)! * i) / (count - 1);
    while (k < far.length - 2 && far[k + 1] < at) k++;
    const t = far[k + 1] > far[k] ? clamp01((at - far[k]) / (far[k + 1] - far[k])) : 0;
    out.push([points[k][0] + (points[k + 1][0] - points[k][0]) * t, points[k][1] + (points[k + 1][1] - points[k][1]) * t]);
  }
  return out;
}

/**
 * Pulls a route tight like a rubber band that walls and furniture push away, so
 * it rounds its corners and goes through the middle of doorways. A point only
 * ever moves to where there is room, so the result is as clear as the route was.
 */
function relax(ground: Ground, points: Point[]): void {
  const walls = points.map(([x, z]) => nearest(ground, x, z));
  for (let round = 0, moved = 1; round < 400 && moved > 3e-4; round++) {
    moved = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const [x, z] = points[i];
      const [a, b] = [points[i - 1], points[i + 1]];
      let nx = x + ((a[0] + b[0]) / 2 - x) * 0.8;
      let nz = z + ((a[1] + b[1]) / 2 - z) * 0.8;
      const wall = walls[i];
      const gap = wall?.distance ?? Infinity;
      if (wall && gap < ROOMY && gap > 0) {
        const push = ((ROOMY - gap) * 0.012) / gap;
        nx += (x - wall.x) * push;
        nz += (z - wall.z) * push;
      }
      const step = Math.max(Math.abs(nx - x), Math.abs(nz - z));
      if (step < 1e-4 || !onFloor(ground.floor, nx, nz)) continue;
      // Someone may start closer to a wall than this, and is then only led away from it.
      const next = nearest(ground, nx, nz);
      if (next && next.distance < Math.min(MARGIN, gap)) continue;
      points[i] = [nx, nz];
      walls[i] = next;
      moved = Math.max(moved, step);
    }
  }
}

/**
 * Evens out a row of numbers without moving its ends: by looking less far around
 * near them, or with `rests`, because the numbers there don't change anyway.
 */
function evenOut(values: number[], reach: number, rests = false): number[] {
  const last = values.length - 1;
  return values.map((_, i) => {
    const r = rests ? reach : Math.min(reach, i, last - i);
    let [sum, weights] = [0, 0];
    for (let k = -r; k <= r; k++) {
      const w = 1 + Math.cos((Math.PI * k) / (r + 1));
      sum += values[Math.min(last, Math.max(0, i + k))] * w;
      weights += w;
    }
    return sum / weights;
  });
}

/** The way from one pose to another, or null when the place can't be reached on foot. */
export function makeLeg(ground: Ground, from: Pose, to: Pose): Leg | null {
  const here: Point = [from.x, from.z];
  const there: Point = [to.x, to.z];
  let line: Point[] = [here, there];
  if (Math.hypot(there[0] - here[0], there[1] - here[1]) > 0.02) {
    const corners = route(ground, here, there);
    const end = corners?.at(-1);
    if (!corners || !end || Math.hypot(end[0] - there[0], end[1] - there[1]) > 0.15) return null;
    line = evenly([here, ...corners.slice(0, -1), there], STEP);
    relax(ground, line);
    line = rounded(ground, evenly(line, FINE));
  }
  // A turn on the spot still needs enough points to turn through.
  if (line.length < 60) line = Array.from({ length: 60 }, (_, i) => between(line, (i / 59) * (line.length - 1)));
  const last = line.length - 1;
  const lengths = line.map((p, i) => (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0));
  const total = lengths.reduce((a, b) => a + b, 0);

  // Where the path leads, at every point. Never jumps from one side to the other, even when it starts behind you.
  const ahead = Math.max(1, Math.round(AHEAD / Math.max(total / last, 1e-6)));
  let heading = from.yaw;
  const headings = line.map(([x, z], i) => {
    const goal = line[Math.min(last, i + ahead)];
    // Too close to the end for a direction to mean anything: keep the last one.
    if (Math.hypot(goal[0] - x, goal[1] - z) > 0.3) heading += turnBetween(heading, Math.atan2(x - goal[0], z - goal[1]));
    return heading;
  });

  // Turn from the first view to where the path leads, and from there to the last view.
  // Short legs have no room to look where they go, so they turn straight from one to the other.
  const over = Math.min(TURN_OVER, total / 2);
  const short = total < 3.5;
  const goal = short ? from.yaw + turnBetween(from.yaw, to.yaw) : heading + turnBetween(heading, to.yaw);
  let passed = 0;
  const aims = line.map((_, i) => {
    passed += lengths[i];
    if (short) return mix(from.yaw, goal, smooth(i / last));
    const leaving = mix(from.yaw, headings[i], smooth(clamp01(passed / over)));
    return mix(leaving, goal, smooth(clamp01((passed - (total - over)) / over)));
  });
  const yaws = evenOut(aims, short ? 0 : Math.round(0.6 / FINE));
  const pitchAt = (part: number) => from.pitch * (1 - smooth(clamp01(part * 2))) + to.pitch * smooth(clamp01(part * 2 - 1)) - 0.04 * Math.sin(Math.PI * part) ** 2;

  // Seconds from the start to each point. Added like this, moving and turning together never break either limit.
  const times = [0];
  for (let i = 1; i <= last; i++) {
    const turned = Math.hypot(yaws[i] - yaws[i - 1], pitchAt(i / last) - pitchAt((i - 1) / last));
    times.push(times[i - 1] + Math.hypot(lengths[i] / SPEED, turned / TURNING));
  }

  // The same again at even times, with a moment's rest at both ends for the turning to ease in and out.
  const count = Math.ceil(times[last] / TICK);
  const poses: Pose[] = [];
  for (let n = -EASE_TURN, i = 1; n <= count + EASE_TURN; n++) {
    const at = Math.min(times[last], Math.max(0, n * TICK));
    while (i < last && times[i] < at) i++;
    const span = times[i] - times[i - 1];
    const t = span > 0 ? clamp01((at - times[i - 1]) / span) : 1;
    const [[ax, az], [bx, bz]] = [line[i - 1], line[i]];
    poses.push({ x: mix(ax, bx, t), z: mix(az, bz, t), yaw: mix(yaws[i - 1], yaws[i], t), pitch: pitchAt((i - 1 + t) / last) });
  }
  const eased = evenOut(poses.map((p) => p.yaw), EASE_TURN, true);
  return { poses: poses.map((p, i) => ({ ...p, yaw: eased[i] })), seconds: (poses.length - 1) * TICK };
}

/** Takes the last small corners off a fine line, wherever that leaves it as clear as it was. */
function rounded(ground: Ground, line: Point[]): Point[] {
  const reach = Math.round(0.24 / FINE);
  const xs = evenOut(line.map((p) => p[0]), reach);
  const zs = evenOut(line.map((p) => p[1]), reach);
  const out = xs.map((x, i): Point => [x, zs[i]]);
  return out.every(([x, z]) => isClear(ground, x, z)) ? out : line;
}

function between(line: readonly Point[], at: number): Point {
  const i = Math.min(line.length - 2, Math.floor(at));
  const t = at - i;
  return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t];
}

/** The pose after `seconds` at full speed. */
export function poseAt({ poses }: Leg, seconds: number): Pose {
  const at = Math.min(poses.length - 1, Math.max(0, seconds / TICK));
  const i = Math.min(poses.length - 2, Math.floor(at));
  const [a, b, t] = [poses[i], poses[i + 1], at - i];
  return { x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: mix(a.yaw, b.yaw, t), pitch: mix(a.pitch, b.pitch, t) };
}

/** How quickly a leg gets up to speed, in speeds per second. */
const EASE = 0.7;

/**
 * The next share of full speed, 0 to 1: gentle starts, and gentle stops at the
 * end of the way or wherever `going` turns false.
 */
export function pace(now: number, left: number, going: boolean, delta: number): number {
  const goal = going ? Math.min(1, Math.sqrt(2 * EASE * Math.max(0, left)) + 0.01) : 0;
  return goal > now ? Math.min(goal, now + EASE * delta) : Math.max(goal, now - EASE * 1.6 * delta);
}
