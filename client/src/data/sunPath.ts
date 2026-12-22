/** A mid-October day at 44° north: low sun all day, which is when a south façade earns its keep. */
export const LATITUDE = (44 * Math.PI) / 180;
export const DECLINATION = (-8.5 * Math.PI) / 180;

/** Sun elevation in radians at a solar hour. Negative is below the horizon. */
export function sunElevation(hour: number): number {
  const angle = ((hour - 12) / 12) * Math.PI;
  return Math.asin(
    Math.sin(LATITUDE) * Math.sin(DECLINATION) + Math.cos(LATITUDE) * Math.cos(DECLINATION) * Math.cos(angle),
  );
}

const HALF_DAY = (Math.acos(-Math.tan(LATITUDE) * Math.tan(DECLINATION)) / Math.PI) * 12;
export const SUNRISE = 12 - HALF_DAY;
export const SUNSET = 12 + HALF_DAY;

/** The hour light maps are baked for, and the hour of Daylight indoors. */
export const SUN_BAKE_HOUR = 10.5;
