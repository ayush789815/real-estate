/**
 * The homepage from top to bottom, as planned in docs/PHASE-5-PLAN.md.
 * Sections that aren't built yet are kept from visitors, and so are their links.
 * No runtime imports.
 */
export type SectionId = 'hero' | 'light' | 'every-home' | 'building' | 'inside' | 'shared' | 'neighbourhood' | 'about' | 'enquire';

export interface Section {
  id: SectionId;
  /** Its heading. */
  name: string;
  /** Its name in the menu, for those that are in it. */
  menu?: string;
  /** Leaves the page's 3D view uncovered. */
  live: boolean;
  built: boolean;
  /** The milestone it belongs to, while it isn't built. */
  milestone?: 'D' | 'E';
  /** Kept from visitors, although it is built, until someone can go inside a home. */
  needsRooms?: boolean;
}

export const ALL_SECTIONS: readonly Section[] = [
  { id: 'hero', name: 'Oriel', live: true, built: true },
  { id: 'light', name: 'Homes by their light', live: true, built: true },
  { id: 'every-home', name: 'Every home', live: false, built: true },
  { id: 'building', name: 'The building', menu: 'Building', live: true, built: true },
  { id: 'inside', name: 'Inside', live: false, built: true, needsRooms: true },
  { id: 'shared', name: 'Shared places', live: true, built: true },
  { id: 'neighbourhood', name: 'The neighbourhood', menu: 'Neighbourhood', live: true, built: false, milestone: 'D' },
  { id: 'about', name: 'About', menu: 'About', live: false, built: true },
  { id: 'enquire', name: 'Enquire', menu: 'Enquire', live: false, built: false, milestone: 'E' },
];

/** `?sections=all` shows the outline of the whole page, for us and not for visitors. `inside`: there are rooms to go into. */
export function chooseSections(search: string, inside: boolean): { sections: readonly Section[]; outline: boolean } {
  const outline = new URLSearchParams(search).get('sections') === 'all';
  return { sections: outline ? ALL_SECTIONS : ALL_SECTIONS.filter((s) => s.built && (inside || !s.needsRooms)), outline };
}

export interface MenuEntry {
  name: string;
  to: string;
}

/** Everything the menu offers: the explorer, then the sections that asked to be in it. */
export function menuOf(sections: readonly Section[], outline: boolean, explorer: string): MenuEntry[] {
  const search = outline ? '?sections=all' : '';
  return [{ name: 'Homes', to: explorer }, ...sections.filter((s) => s.menu).map((s) => ({ name: s.menu!, to: `/${search}#${s.id}` }))];
}
