import { BUILDING_PATH } from './places';
import { chooseSections, menuOf } from './sections';

/** Chosen once per visit. */
export const { sections: SECTIONS, outline: OUTLINE } = chooseSections(window.location.search);
export const MENU = menuOf(SECTIONS, OUTLINE, BUILDING_PATH);
export const TOP_PATH = OUTLINE ? '/?sections=all' : '/';
