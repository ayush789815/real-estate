/**
 * Where the visitor stands and looks, whether they walk or take the tour.
 * Outside the stores, because it changes every frame: the 3D view writes it,
 * and the small floor plan reads it. Both cameras carry on from here, so
 * nobody loses their place by switching. `home` is empty outside.
 */
export const visitor = { home: '', room: '', x: 0, z: 0, yaw: 0, pitch: 0 };

/** What the touch stick asks for: x to the right, y forwards, each from -1 to 1. */
export const stick = { x: 0, y: 0 };
