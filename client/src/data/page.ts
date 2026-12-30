import { BUILDING_PATH } from './places';
import { SHOW_HOME } from './rooms';
import { chooseSections, menuOf } from './sections';

/** Chosen once per visit. */
export const { sections: SECTIONS, outline: OUTLINE } = chooseSections(window.location.search, SHOW_HOME !== null);
export const MENU = menuOf(SECTIONS, OUTLINE, BUILDING_PATH);
export const TOP_PATH = OUTLINE ? '/?sections=all' : '/';
