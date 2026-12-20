/**
 * The visitor's body. Outside the stores, because it changes every frame: the
 * 3D view writes it, and the small floor plan and the touch stick share it.
 */
export const visitor = { x: 0, z: 0, yaw: 0 };

/** What the touch stick asks for: x to the right, y forwards, each from -1 to 1. */
export const stick = { x: 0, y: 0 };
