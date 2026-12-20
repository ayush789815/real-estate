import { create } from 'zustand';
import sizes from '@/data/asset-sizes.json';

interface LoadingState {
  bytes: Record<string, number>;
  report: (url: string, loaded: number) => void;
}

const totalFor = (url: string): number => (sizes as Record<string, number>)[url] ?? 1_000_000;

/** Bytes received per model file. Totals come from the asset pipeline. */
export const useLoading = create<LoadingState>((set) => ({
  bytes: {},
  report: (url, loaded) => set((s) => ({ bytes: { ...s.bytes, [url]: Math.min(loaded, totalFor(url)) } })),
}));

export const markLoaded = (url: string) => useLoading.getState().report(url, totalFor(url));

export function loadingProgress(bytes: Record<string, number>, urls: readonly string[]): number {
  let loaded = 0;
  let total = 0;
  for (const url of urls) {
    total += totalFor(url);
    loaded += bytes[url] ?? 0;
  }
  return total ? loaded / total : 0;
}
