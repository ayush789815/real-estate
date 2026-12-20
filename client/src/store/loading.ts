import { create } from 'zustand';
import { bytesOf } from '@/data/models';

interface LoadingState {
  bytes: Record<string, number>;
  report: (url: string, loaded: number) => void;
}

/** Bytes received per model file. Totals come from the asset pipeline. */
export const useLoading = create<LoadingState>((set) => ({
  bytes: {},
  report: (url, loaded) => set((s) => ({ bytes: { ...s.bytes, [url]: Math.min(loaded, bytesOf(url)) } })),
}));

export const markLoaded = (url: string) => useLoading.getState().report(url, bytesOf(url));

export function loadingProgress(bytes: Record<string, number>, urls: readonly string[]): number {
  let loaded = 0;
  let total = 0;
  for (const url of urls) {
    total += bytesOf(url);
    loaded += bytes[url] ?? 0;
  }
  return total ? loaded / total : 0;
}
