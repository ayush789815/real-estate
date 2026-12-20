/**
 * Counts rendered frames so that expensive passes can take turns: the sun's
 * shadow map on odd frames, the water's mirror image on even ones.
 */
export const frameClock = { count: 0 };

export const isShadowFrame = () => frameClock.count % 2 === 1;
