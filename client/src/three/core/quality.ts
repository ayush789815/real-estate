export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  maxDpr: number;
  shadowMap: number;
  /** Height in pixels of the water's reflection buffer. 0 uses the sky only. */
  reflection: number;
  bloom: boolean;
  multisampling: number;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: { maxDpr: 1.6, shadowMap: 4096, reflection: 800, bloom: true, multisampling: 4 },
  medium: { maxDpr: 1.5, shadowMap: 2048, reflection: 480, bloom: true, multisampling: 2 },
  low: { maxDpr: 1.25, shadowMap: 1024, reflection: 0, bloom: false, multisampling: 2 },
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

/** First guess from what the browser tells us; the governor corrects it from measured frame rate. */
export function detectQuality(): QualityTier {
  const pinned = pinnedQuality();
  if (pinned) return pinned;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  if (memory <= 2 || cores <= 2) return 'low';
  if (coarse || small || memory <= 4 || cores <= 4) return 'medium';
  return 'high';
}

export function supportsWebGL2(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}
