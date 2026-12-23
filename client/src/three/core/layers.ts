/**
 * Objects on this layer are drawn by the main camera but left out of the
 * water's mirror image, where they would cost a second draw and not be missed.
 */
export const UNREFLECTED_LAYER = 1;
/** Out of sight, so left out of the picture. Still throws shadows, and is still there for reflections. */
export const UNSEEN_LAYER = 2;
