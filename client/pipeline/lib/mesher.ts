export type Vec3 = [number, number, number];

export type MaterialName =
  | 'Concrete'
  | 'Bronze'
  | 'Glass'
  | 'Timber'
  | 'Interior'
  | 'Foliage'
  | 'Bark'
  | 'Grass'
  | 'Paving'
  | 'Terrain'
  | 'Lamp'
  | 'Mirror';

export interface Tag {
  material: MaterialName;
  floor?: number;
  home?: string;
}

export interface SurfaceOptions {
  /** Largest grid cell, in metres. Baked light is stored per vertex, so this sets its resolution. */
  cell?: number;
  color?: Vec3;
  /** Lamp light arriving at a point, baked into the vertex. */
  light?: (p: Vec3, n: Vec3) => number;
  /** 0..1: how far into the evening this surface's lamp switches on. Above 1 stays off. */
  threshold?: number;
  /** A lampshade or light strip, as opposed to something a lamp shines on. */
  glow?: boolean;
}

/** A light the generator used, kept so a model can be exported the way an artist would deliver it. */
export interface LampMark {
  floor: number;
  home?: string;
  room: string;
  at: Vec3;
  power: number;
  threshold: number;
}

/** Growable vertex data for everything that shares a floor, home and material. */
export class Part {
  readonly tag: Tag;
  position: number[] = [];
  normal: number[] = [];
  uv: number[] = [];
  color: number[] = [];
  /** x: sky visibility, y: lamp light, z: lamp threshold. */
  bake: number[] = [];
  index: number[] = [];

  constructor(tag: Tag) {
    this.tag = tag;
  }
  get vertexCount() {
    return this.position.length / 3;
  }
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export type BoxFace = '+x' | '-x' | '+y' | '-y' | '+z' | '-z';

export class Mesher {
  readonly lamps: LampMark[] = [];
  private readonly map = new Map<string, Part>();
  private readonly plain: boolean;

  /**
   * `plain` writes the geometry as an artist would hand it over: no extra
   * vertices for baked light, and lampshades in a material of their own.
   */
  constructor(plain = false) {
    this.plain = plain;
  }

  part(tag: Tag): Part {
    const key = `${tag.floor ?? '-'}|${tag.home ?? '-'}|${tag.material}`;
    let part = this.map.get(key);
    if (!part) this.map.set(key, (part = new Part({ ...tag })));
    return part;
  }

  get parts(): Part[] {
    return [...this.map.values()];
  }

  /** Flat rectangle spanned by `u` and `v`; its front faces along u × v. UVs are world metres. */
  quad(tag: Tag, origin: Vec3, u: Vec3, v: Vec3, options: SurfaceOptions = {}): void {
    const { color = [1, 1, 1], light, threshold = 2 } = options;
    const cell = this.plain ? Infinity : (options.cell ?? 1.1);
    const part = this.part(this.plain && options.glow ? { ...tag, material: 'Lamp' } : tag);
    const lu = length(u);
    const lv = length(v);
    if (lu < 1e-5 || lv < 1e-5) return;
    const nu = Math.max(1, Math.ceil(lu / cell - 1e-6));
    const nv = Math.max(1, Math.ceil(lv / cell - 1e-6));
    const n = normalize(cross(u, v));
    const uh = normalize(u);
    const vh = normalize(v);
    const base = part.vertexCount;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const a = i / nu;
        const b = j / nv;
        const p: Vec3 = [
          origin[0] + u[0] * a + v[0] * b,
          origin[1] + u[1] * a + v[1] * b,
          origin[2] + u[2] * a + v[2] * b,
        ];
        part.position.push(...p);
        part.normal.push(...n);
        part.uv.push(dot(p, uh), dot(p, vh));
        part.color.push(...color);
        part.bake.push(1, light ? light(p, n) : 0, threshold);
      }
    }
    const row = nu + 1;
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = base + j * row + i;
        part.index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row);
      }
    }
  }

  box(tag: Tag, min: Vec3, max: Vec3, options: SurfaceOptions & { skip?: BoxFace[] } = {}): void {
    const [x0, y0, z0] = min;
    const [x1, y1, z1] = max;
    const w = x1 - x0;
    const h = y1 - y0;
    const d = z1 - z0;
    const skip = options.skip ?? [];
    if (!skip.includes('+x')) this.quad(tag, [x1, y0, z1], [0, 0, -d], [0, h, 0], options);
    if (!skip.includes('-x')) this.quad(tag, [x0, y0, z0], [0, 0, d], [0, h, 0], options);
    if (!skip.includes('+z')) this.quad(tag, [x0, y0, z1], [w, 0, 0], [0, h, 0], options);
    if (!skip.includes('-z')) this.quad(tag, [x1, y0, z0], [-w, 0, 0], [0, h, 0], options);
    if (!skip.includes('+y')) this.quad(tag, [x0, y1, z1], [w, 0, 0], [0, 0, -d], options);
    if (!skip.includes('-y')) this.quad(tag, [x0, y0, z0], [w, 0, 0], [0, 0, d], options);
  }

  /** Free-form triangles with explicit normals and UVs. */
  raw(
    tag: Tag,
    data: { position: number[]; normal: number[]; uv: number[]; color?: number[]; bake?: number[]; index: number[] },
  ): void {
    const part = this.part(tag);
    const base = part.vertexCount;
    const count = data.position.length / 3;
    const push = (target: number[], source: number[]) => {
      for (let i = 0; i < source.length; i++) target.push(source[i]);
    };
    push(part.position, data.position);
    push(part.normal, data.normal);
    push(part.uv, data.uv);
    push(part.color, data.color ?? new Array(count * 3).fill(1));
    if (data.bake) push(part.bake, data.bake);
    else for (let i = 0; i < count; i++) part.bake.push(1, 0, 2);
    for (const i of data.index) part.index.push(base + i);
  }
}

/** sRGB hex to the linear values glTF expects. */
export function linear(hex: string): Vec3 {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}
