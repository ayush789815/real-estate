import type { SectionId } from '@/data/sections';

/** How far each section of the homepage has been scrolled, 0 to 1. Read every frame, so nothing is told when it changes. */
export const scrolled: Partial<Record<SectionId, number>> = {};
