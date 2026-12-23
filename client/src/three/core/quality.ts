import { judgeDevice, type Device } from './device.ts';

export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  maxDpr: number;
  shadowMap: number;
  /** Height in pixels of the water's reflection buffer. 0 uses the sky only. */
  reflection: number;
  bloom: boolean;
  multisampling: number;
  /** Share of the grass that is drawn. Trees are always all there: they make the skyline. */
  grass: number;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: { maxDpr: 1.6, shadowMap: 4096, reflection: 800, bloom: true, multisampling: 4, grass: 1 },
  medium: { maxDpr: 1.5, shadowMap: 2048, reflection: 480, bloom: true, multisampling: 2, grass: 0.6 },
  low: { maxDpr: 1.25, shadowMap: 1024, reflection: 0, bloom: false, multisampling: 2, grass: 0.35 },
};

/** One rung of the ladder the quality governor moves along. */
export interface QualityLevel {
  tier: QualityTier;
  dpr: number;
}

const ORDER: QualityTier[] = ['high', 'medium', 'low'];
/** Resolution goes first within a tier: it is the least visible saving and needs no new resources. */
const STEPS: Record<QualityTier, number[]> = { high: [1, 0.85], medium: [0.9, 0.78], low: [1, 0.8] };

/**
 * Best to cheapest, starting at `tier`. Steps that would change nothing on this
 * display are left out, so the governor never waits on a change with no effect.
 */
export function buildLadder(tier: QualityTier, devicePixelRatio: number): QualityLevel[] {
  const ladder: QualityLevel[] = [];
  for (const name of ORDER.slice(ORDER.indexOf(tier))) {
    const steps = name === tier && name !== 'high' ? [1, ...STEPS[name].filter((s) => s < 0.9)] : STEPS[name];
    for (const step of steps) {
      const floor = name === 'low' ? 0.75 : 1;
      const full = Math.min(devicePixelRatio, QUALITY[name].maxDpr);
      const last = ladder.at(-1);
      const wanted = Math.round(Math.max(Math.min(full, floor), full * step) * 100) / 100;
      const dpr = Math.min(wanted, last?.dpr ?? wanted);
      if (last?.tier === name && last.dpr === dpr) continue;
      ladder.push({ tier: name, dpr });
    }
  }
  return ladder;
}

/** ?quality=high|medium|low holds one tier at full resolution, for testing. */
export function pinnedQuality(): QualityTier | null {
  const value = new URLSearchParams(window.location.search).get('quality');
  return ORDER.find((tier) => tier === value) ?? null;
}

let graphics: { name: string } | null | undefined;

/** The graphics chip, or null when this browser can't draw in 3D. Asked once, because it takes a context of its own. */
function readGraphics(): { name: string } | null {
  if (graphics !== undefined) return graphics;
  graphics = null;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const names = gl.getExtension('WEBGL_debug_renderer_info');
      graphics = { name: String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) };
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Some browsers throw instead of saying no.
  }
  return graphics;
}

export const supportsWebGL2 = (): boolean => readGraphics() !== null;

function readDevice(): Device {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  return judgeDevice({
    touch: window.matchMedia('(pointer: coarse)').matches,
    shortSide: Math.min(window.innerWidth, window.innerHeight),
    cores: hardwareConcurrency ?? 4,
    memory: deviceMemory,
    graphics: readGraphics()?.name,
  });
}

/** Judged once per visit. */
export const DEVICE: Device = typeof window === 'undefined' ? judgeDevice({ touch: false, shortSide: 1000, cores: 8 }) : readDevice();

/** Where this device starts; the governor corrects it from measured frame rate. */
export const startingTier = (): QualityTier => pinnedQuality() ?? DEVICE.tier;

const MEMORY = 'oriel-quality';

/**
 * The level this device settled on earlier in this visit, so a slow phone
 * doesn't have to find out again on every page load. Kept in the tab, not beyond.
 */
export function recallLevel(ladder: readonly QualityLevel[]): number {
  try {
    const [tier, dpr] = (sessionStorage.getItem(MEMORY) ?? '').split(' ');
    return Math.max(0, ladder.findIndex((l) => l.tier === tier && l.dpr === Number(dpr)));
  } catch {
    return 0;
  }
}

export function rememberLevel({ tier, dpr }: QualityLevel): void {
  try {
    sessionStorage.setItem(MEMORY, `${tier} ${dpr}`);
  } catch {
    // Storage can be switched off. Then it is measured again.
  }
}
