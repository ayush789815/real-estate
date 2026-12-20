import { Color, Vector3 } from 'three';

/**
 * Uniform objects shared by the sky, water and every model material. The
 * daylight rig writes them once a frame; nothing else needs to know the time.
 */
export const daylightUniforms = {
  uTime: { value: 0 },
  uSunDirection: { value: new Vector3(0, 1, 0) },
  uZenith: { value: new Color() },
  uHorizon: { value: new Color() },
  uGlow: { value: new Color() },
  uCloud: { value: new Color() },
  uGround: { value: new Color() },
  uSunColor: { value: new Color() },
  uFogDensity: { value: 0 },
  uLamps: { value: 0 },
  uLampColor: { value: new Color('#ffc07a') },
};
