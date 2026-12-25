export interface Chapter {
  id: string;
  /** Span of the hero, 0..1, during which the words are on screen. */
  from: number;
  to: number;
  heading: string;
  body: string;
}

export const DEVELOPMENT = {
  name: 'Oriel',
  summary: 'Thirty-four homes on the harbour, each with a room that steps out of the building to meet the light.',
  /** Which facts on the site aren't real. Replace it when they are. */
  standing: 'Oriel is a fictional development. Its homes, sizes and availability are sample data.',
  /** What the 3D view shows, for people who can't see it. */
  sceneDescription:
    'The picture behind this text is a 3D view of the building through one day. At sunrise it stands across the water, thirteen storeys of pale concrete with bronze-framed bays stepping out at different points on every floor. By late morning the view is close to one corner. In the afternoon it is high up, looking along the front to the harbour and the hills. After sunset it is across the water again, with the lamps on.',
} as const;

export const CHAPTERS: Chapter[] = [
  {
    id: 'bay',
    from: 0.27,
    to: 0.47,
    heading: 'An oriel is a window you can stand in',
    body: 'Every home has one: a bronze-framed bay, 2.8 metres deep, set past the edge of the façade so it catches the sun from the side.',
  },
  {
    id: 'south',
    from: 0.57,
    to: 0.76,
    heading: 'Every living room faces south',
    body: 'Glass runs floor to ceiling across the front and turns the corner at each end, so the harbour stays in view from the back of the room.',
  },
  {
    id: 'evening',
    from: 0.88,
    to: 1.01,
    heading: 'Then people come home',
    body: 'Sunset is at twenty-seven minutes past five. The lamps go on one room at a time.',
  },
];
