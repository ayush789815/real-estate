import type { Shot } from './heroShots.ts';

/**
 * A section over the 3D view is a row of passages: stretches of scrolling, each
 * with words that rest at the foot of the screen. Lengths are in screens.
 * See sections/stage/Passage.tsx.
 */
export type Hold = readonly [from: number, to: number];

/** Where along the whole section the words of each passage are at rest, 0 to 1. */
export function holdsOf(lengths: readonly number[]): Hold[] {
  const total = lengths.reduce((sum, l) => sum + l, 0) - 1;
  let start = 0;
  return lengths.map((length) => {
    // They come up with their passage, and stop once they are all on screen: about half a screen early.
    const from = Math.max(0, start - 0.4) / total;
    start += length;
    return [from, Math.min(1, (start - 1) / total)];
  });
}

/** Where the camera stands, seen from what it looks at. */
export interface Angle {
  /** From straight in front, in radians; positive is from the east. */
  azimuth: number;
  /** Metres above it. */
  above: number;
  distance: number;
  /** Metres it sits to the right of the middle of the picture, and above it. */
  right: number;
  up: number;
  fov: number;
}

export function shotAt([x, y, z]: readonly [number, number, number], { azimuth, above, distance, right, up, fov }: Angle): Omit<Shot, 'at'> {
  const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
  return {
    position: [x + sin * distance - cos * right, y + above, z + cos * distance + sin * right],
    target: [x - cos * right, y - up, z + sin * right],
    fov,
  };
}
