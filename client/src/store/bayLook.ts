/** Which way someone looks out of the bay, in radians from straight ahead. Read every frame; positive is to the left and up. */
export const bayLook = { yaw: 0, pitch: 0 };

/** The sides of a bay are solid, so there is nothing to see beyond this. */
const FURTHEST = { yaw: 0.5, up: 0.35, down: -0.45 };
const within = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

export function turnInBay(yaw: number, pitch = 0): void {
  bayLook.yaw = within(bayLook.yaw + yaw, -FURTHEST.yaw, FURTHEST.yaw);
  bayLook.pitch = within(bayLook.pitch + pitch, FURTHEST.down, FURTHEST.up);
}
