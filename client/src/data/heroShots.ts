/**
 * Where the camera stands in the hero, in metres. Shared by the site and by
 * `npm run model:cameras`, which gives the artist the same views in Blender.
 * A building of a different size needs these revised. No runtime imports.
 */
export interface Shot {
  /** Progress at which the camera arrives. */
  at: number;
  position: [number, number, number];
  target: [number, number, number];
  /** Vertical, in degrees. */
  fov: number;
}

export const LANDSCAPE: Shot[] = [
  { at: 0, position: [58, 3, 95], target: [-14, 20.8, 7], fov: 35 },
  { at: 0.36, position: [33, 15, 31], target: [3, 22, 4], fov: 36 },
  { at: 0.66, position: [-25.5, 37, 21.5], target: [2, 33, 4], fov: 38 },
  { at: 1, position: [-64, 12, 91], target: [-14, 20, 0], fov: 33 },
];

export const PORTRAIT: Shot[] = [
  { at: 0, position: [56, 3.2, 108], target: [0, 14, 0], fov: 42 },
  { at: 0.36, position: [33, 13, 40], target: [5, 19, 4], fov: 46 },
  { at: 0.66, position: [-27, 38, 30], target: [-2, 31, 4], fov: 48 },
  { at: 1, position: [-58, 14, 118], target: [0, 14, 0], fov: 40 },
];
