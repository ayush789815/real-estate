/**
 * Counts rendered frames so that expensive passes can take turns: the sun's
 * shadow map on odd frames, the water's mirror image on even ones.
 */
export const frameClock = { count: 0 };

/** Set `wanted` whenever something that casts a shadow has moved; the sun redraws its map once. */
export const shadowRequest = { wanted: false };

export const isShadowFrame = () => frameClock.count % 2 === 1;

/** `busy` while the scene is drawn into a reflection. Mirrors then show the picture they have, instead of drawing one within the other. */
export const offscreen = { busy: false };
