import { useCallback, type RefObject } from 'react';
import type { SectionId } from '@/data/sections';
import { useScrollProgress } from '@/hooks/useScrollProgress';
import { scrolled } from '@/store/scrolled';
import { useTurn } from './useTurn';

/** For a section over the 3D view: gives it its turn, and tells the camera how far it has been scrolled. */
export function useLiveSection(id: SectionId, ref: RefObject<HTMLElement | null>): void {
  useTurn(id, ref);
  useScrollProgress(ref, useCallback((progress: number) => void (scrolled[id] = progress), [id]));
}
