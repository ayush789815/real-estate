/**
 * Decides when to trade detail for frame rate. Pure logic with no three.js or
 * DOM, so its behaviour can be tested (tests/qualityGovernor.test.ts).
 *
 * Hysteresis, so quality never flickers:
 * - dropping needs a sustained low rate; climbing needs a much longer good one
 * - the two thresholds are apart, and nothing happens between them
 * - every change is followed by a settling period that isn't measured
 * - a level that failed straight after a climb is never tried again
 * - if dropping doesn't help, something else is the limit (a 30 Hz screen, a
 *   phone in low-power mode, another program using the GPU). The quality from
 *   before is restored, and nothing is lowered again until a good frame rate
 *   has shown that the limit is gone
 */
export interface GovernorOptions {
  /** Windows averaging below this count against the current level. */
  dropBelow: number;
  /** A window below this counts double. */
  severeBelow: number;
  /** Windows must all average above this to earn a climb. */
  climbAbove: number;
  windowMs: number;
  dropAfterWindows: number;
  climbAfterWindows: number;
  settleMs: number;
  /** A drop within this many windows of a climb rules that level out. */
  probationWindows: number;
}

export const GOVERNOR_DEFAULTS: GovernorOptions = {
  dropBelow: 54,
  severeBelow: 42,
  climbAbove: 58,
  windowMs: 500,
  dropAfterWindows: 4,
  climbAfterWindows: 24,
  settleMs: 1200,
  probationWindows: 24,
};

/** Pauses this long are tab switches or downloads, not slow rendering. */
const STALL_MS = 250;
/** Two drops that together gain less than this mean the GPU isn't the limit. */
const WORTHWHILE_GAIN = 1.1;

export class QualityGovernor {
  /** 0 is the best level; higher numbers are cheaper. */
  level = 0;
  private readonly levels: number;
  private readonly options: GovernorOptions;
  private best = 0;
  private frames = 0;
  private elapsed = 0;
  private settling: number;
  private strain = 0;
  private calm = 0;
  private sinceClimb = Number.POSITIVE_INFINITY;
  private drops: { level: number; fps: number }[] = [];
  /** Lowering quality was tried and made no difference. */
  private futile = false;

  /** `level` is where to start, when it is known what this device can do. Better levels stay within reach. */
  constructor(levels: number, options: Partial<GovernorOptions> = {}, level = 0) {
    this.levels = levels;
    this.level = level;
    this.options = { ...GOVERNOR_DEFAULTS, ...options };
    this.settling = this.options.settleMs;
  }

  /** Feed the time since the last frame. Returns the new level when it changes, otherwise null. */
  frame(deltaMs: number): number | null {
    if (deltaMs <= 0) return null;
    if (deltaMs > STALL_MS) {
      this.resetWindow();
      return null;
    }
    if (this.settling > 0) {
      this.settling -= deltaMs;
      return null;
    }
    this.frames += 1;
    this.elapsed += deltaMs;
    if (this.elapsed < this.options.windowMs) return null;
    const fps = (this.frames * 1000) / this.elapsed;
    this.resetWindow();
    return this.judge(fps);
  }

  /** Forget the current measurement, for instance after rendering was paused. */
  pause(): void {
    this.resetWindow();
    this.strain = 0;
    this.settling = this.options.settleMs;
  }

  private judge(fps: number): number | null {
    const o = this.options;
    this.sinceClimb += 1;

    if (fps < o.dropBelow) {
      this.calm = 0;
      if (this.futile) return null;
      this.strain += fps < o.severeBelow ? 2 : 1;
      return this.strain >= o.dropAfterWindows ? this.drop(fps) : null;
    }
    this.strain = 0;
    this.drops = [];
    if (fps >= o.climbAbove) {
      this.calm += 1;
      this.futile = false;
    } else {
      this.calm = 0;
    }
    return this.calm >= o.climbAfterWindows ? this.climb() : null;
  }

  private drop(fps: number): number | null {
    const first = this.drops.at(-2);
    if (first && fps < first.fps * WORTHWHILE_GAIN) {
      this.futile = true;
      const before = this.drops[0].level;
      this.drops = [];
      return this.change(before);
    }
    if (this.sinceClimb <= this.options.probationWindows) this.best = this.level + 1;
    if (this.level >= this.levels - 1) {
      this.strain = 0;
      return null;
    }
    this.drops.push({ level: this.level, fps });
    return this.change(this.level + 1);
  }

  private climb(): number | null {
    this.calm = 0;
    if (this.level <= this.best) return null;
    this.sinceClimb = 0;
    return this.change(this.level - 1);
  }

  private change(level: number): number | null {
    const changed = level !== this.level;
    this.level = level;
    this.strain = 0;
    this.calm = 0;
    this.settling = this.options.settleMs;
    this.resetWindow();
    return changed ? level : null;
  }

  private resetWindow(): void {
    this.frames = 0;
    this.elapsed = 0;
  }
}
