/**
 * What kind of device this is, from what the browser will tell. Pure logic, so
 * the rules can be tested (tests/device.test.ts). It is only the first guess:
 * measured frame times correct it from there (qualityGovernor.ts).
 */
import type { QualityTier } from './quality.ts';

export interface Signals {
  /** The main way of pointing is a finger. */
  touch: boolean;
  /** Shorter side of the screen, in CSS pixels. */
  shortSide: number;
  cores: number;
  /** Gigabytes, rounded by the browser. Safari and Firefox don't say. */
  memory?: number;
  /** The graphics chip by name, where the browser gives it. */
  graphics?: string;
}

/**
 * How much graphics memory to use. Decided once, before anything is loaded,
 * because changing these later would mean loading or drawing it all again.
 */
export interface Budget {
  /** Pixels along each side of the prepared skies, and of the reflections captured in rooms. */
  sky: number;
  probe: number;
  /** Longest side of a picture on the building and its surroundings. Larger ones are halved until they fit. */
  texture: number;
  /** How sharp surfaces stay when seen at a low angle. */
  anisotropy: number;
  /** Rooms behind more than this many doors are freed. */
  reach: number;
}

export interface Device {
  tier: QualityTier;
  budget: Budget;
}

const LARGE: Budget = { sky: 128, probe: 256, texture: 4096, anisotropy: 8, reach: Infinity };
const MIDDLE: Budget = { sky: 64, probe: 128, texture: 1024, anisotropy: 8, reach: 2 };
const SMALL: Budget = { sky: 64, probe: 128, texture: 512, anisotropy: 4, reach: 1 };

/** Drawing done by the processor, for want of a graphics chip. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;
/** Entry-level or old phone chips. */
const WEAK = /adreno[^0-9]*(?:[2-5]\d\d|6[01]\d)\b|mali-(?:4\d\d|t\d+|g(?:31|51|52|57))\b|powervr|videocore/i;
/** Graphics built into older laptop processors. */
const MODEST = /intel[^a-z]*(?:\(r\))?[^a-z]*(?:u?hd|iris)|radeon.*vega (?:3|6|8)\b/i;

export function judgeDevice({ touch, shortSide, cores, memory = 8, graphics = '' }: Signals): Device {
  const phone = shortSide < 600;
  const budget = phone || memory <= 3 ? SMALL : touch || memory <= 4 ? MIDDLE : LARGE;
  if (SOFTWARE.test(graphics) || WEAK.test(graphics) || memory <= 2 || cores <= 2) return { tier: 'low', budget: SMALL };
  if (touch || phone || memory <= 4 || cores <= 4 || MODEST.test(graphics)) return { tier: 'medium', budget };
  return { tier: 'high', budget };
}
