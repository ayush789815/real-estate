import { Vector3 } from 'three';
import { DECLINATION, LATITUDE, sunElevation } from '../../data/sunPath.ts';

/** Unit vector towards the sun. The façade faces +Z (south), so east is +X. */
export function sunDirection(hour: number, target = new Vector3(), declination = DECLINATION): Vector3 {
  const angle = ((hour - 12) / 12) * Math.PI;
  const up = Math.sin(sunElevation(hour, declination));
  const west = Math.cos(declination) * Math.sin(angle);
  const south =
    Math.sin(LATITUDE) * Math.cos(declination) * Math.cos(angle) - Math.cos(LATITUDE) * Math.sin(declination);
  return target.set(-west, up, south).normalize();
}
