/** Physical keys, so W A S D sits in the same place on every keyboard layout. */
const MOVES: Record<string, readonly [right: number, forward: number, turn: number]> = {
  KeyW: [0, 1, 0],
  ArrowUp: [0, 1, 0],
  KeyS: [0, -1, 0],
  ArrowDown: [0, -1, 0],
  KeyA: [-1, 0, 0],
  ArrowLeft: [-1, 0, 0],
  KeyD: [1, 0, 0],
  ArrowRight: [1, 0, 0],
  KeyQ: [0, 0, 1],
  KeyE: [0, 0, -1],
};

export interface Keys {
  /** Adds up the keys held down right now. Walking diagonally is no faster. */
  read: () => { right: number; forward: number; turn: number; fast: boolean };
  stop: () => void;
}

/** Follows the walking keys. Typing, shortcuts and open lists keep their keys. */
export function listenToKeys(): Keys {
  const held = new Set<string>();
  const down = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return held.clear();
    if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], nav')) return;
    if (!Object.hasOwn(MOVES, event.code)) return;
    held.add(event.code);
    event.preventDefault();
  };
  let fast = false;
  const shift = (event: KeyboardEvent) => {
    fast = event.shiftKey;
  };
  const up = (event: KeyboardEvent) => held.delete(event.code);
  // Keys released in another window are never heard of.
  const forget = () => held.clear();
  window.addEventListener('keydown', down);
  window.addEventListener('keydown', shift);
  window.addEventListener('keyup', up);
  window.addEventListener('keyup', shift);
  window.addEventListener('blur', forget);
  document.addEventListener('visibilitychange', forget);
  return {
    read: () => {
      let [right, forward, turn] = [0, 0, 0];
      for (const code of held) {
        const move = MOVES[code];
        right += move[0];
        forward += move[1];
        turn += move[2];
      }
      // Both W and the up arrow is still one step forward.
      [right, forward, turn] = [Math.sign(right), Math.sign(forward), Math.sign(turn)];
      const length = Math.max(1, Math.hypot(right, forward));
      return { right: right / length, forward: forward / length, turn, fast };
    },
    stop: () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keydown', shift);
      window.removeEventListener('keyup', up);
      window.removeEventListener('keyup', shift);
      window.removeEventListener('blur', forget);
      document.removeEventListener('visibilitychange', forget);
    },
  };
}
