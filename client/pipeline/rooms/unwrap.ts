import { Mesher, type Part, type SurfaceOptions, type Tag, type Vec3 } from '../lib/mesher.ts';

/** A flat rectangle, and which of its part's corners belong to it. */
export interface Quad {
  part: Part;
  from: number;
  to: number;
  origin: Vec3;
  u: Vec3;
  v: Vec3;
}

/** A mesher that remembers the rectangles it was given, so that each can get light of its own. */
export class QuadMesher extends Mesher {
  readonly quads: Quad[] = [];

  override quad(tag: Tag, origin: Vec3, u: Vec3, v: Vec3, options: SurfaceOptions = {}): void {
    const part = this.part(tag);
    const from = part.vertexCount;
    super.quad(tag, origin, u, v, options);
    if (part.vertexCount > from) this.quads.push({ part, from, to: part.vertexCount, origin, u, v });
  }
}

/** A lit rectangle where it stands in the building. */
export interface LitSurface {
  origin: Vec3;
  u: Vec3;
  v: Vec3;
  /** How much light it gives back, 0 to 1. */
  albedo: number;
  lamp: boolean;
}

export interface LightMapLayout {
  /** Width and height of the light map, in pixels. */
  size: number;
  surfaces: LitSurface[];
  /** The pixels each surface has to itself, `EDGE` pixels away from the next. */
  places: { x: number; y: number; w: number; h: number }[];
}

/** Free pixels around each surface, so that neighbours don't bleed into each other. */
export const EDGE = 2;
/** Pixels per metre. Coarse, but bounced light has no fine detail. */
const DENSITY = 12;

/** Packs the surfaces in rows, tallest first, into the smallest square that holds them. */
export function layOut(surfaces: LitSurface[]): LightMapLayout {
  const pixels = (d: Vec3) => Math.max(1, Math.ceil(Math.hypot(...d) * DENSITY));
  const sizes = surfaces.map(({ u, v }) => ({ w: pixels(u), h: pixels(v) }));
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b].h - sizes[a].h || sizes[b].w - sizes[a].w);
  for (let size = 128; ; size *= 2) {
    const places = new Array<LightMapLayout['places'][number]>(surfaces.length);
    let [x, y, row] = [0, 0, 0];
    let fits = true;
    for (const i of order) {
      const { w, h } = sizes[i];
      if (x + w + EDGE * 2 > size) [x, y, row] = [0, y + row, 0];
      if (w + EDGE * 2 > size || y + h + EDGE * 2 > size) {
        fits = false;
        break;
      }
      places[i] = { x: x + EDGE, y: y + EDGE, w, h };
      x += w + EDGE * 2;
      row = Math.max(row, h + EDGE * 2);
    }
    if (fits) return { size, surfaces, places };
  }
}
