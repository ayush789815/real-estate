/** A mid-October day at 44° north: low sun all day, which is when a south façade earns its keep. */
export const LATITUDE = (44 * Math.PI) / 180;
export const DECLINATION = (-8.5 * Math.PI) / 180;

/** Sun elevation in radians at a solar hour. Negative is below the horizon. */
export function sunElevation(hour: number, declination = DECLINATION): number {
  const angle = ((hour - 12) / 12) * Math.PI;
  return Math.asin(
    Math.sin(LATITUDE) * Math.sin(declination) + Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(angle),
  );
}

/** Hours from sunrise to noon, and from noon to sunset. */
export const halfDay = (declination: number): number => (Math.acos(-Math.tan(LATITUDE) * Math.tan(declination)) / Math.PI) * 12;
export const SUNRISE = 12 - halfDay(DECLINATION);
export const SUNSET = 12 + halfDay(DECLINATION);

/** The hour light maps are baked for, and the hour of Daylight indoors. */
export const SUN_BAKE_HOUR = 10.5;
