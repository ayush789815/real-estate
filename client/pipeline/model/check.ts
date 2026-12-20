import type { Document } from '@gltf-transform/core';
import { ALL_HOMES, BUILDING } from '../../src/data/building.ts';
import { ROLE_PREFIXES } from '../../src/data/materialRoles.ts';
import { FLOOR_NAME, triangles, UNIT_NAME, type Piece, type SourceModel } from './source.ts';

export type Part = 'tower' | 'site';

export interface Issue {
  /** Errors stop the import. Warnings are handled, but the artist should know. */
  level: 'error' | 'warning';
  code: string;
  message: string;
}

/** Limits from docs/MODEL-SPEC.md, section 6. */
export const BUDGET = { tower: 450_000, towerLow: 120_000, site: 900_000, meshes: 300 } as const;

/** Extensions that cost a lot, or that the site's own shaders replace. */
const UNSUPPORTED: Record<string, string> = {
  KHR_materials_transmission: 'Transmission is ignored, because it would draw the whole scene twice. Use plain alpha of 0.1 to 0.2',
  KHR_materials_volume: 'Volume is ignored',
  KHR_lights_punctual: 'Lights are ignored. Mark each lamp with an Empty named Unit_FFNN_Lamp_…',
};

/** "a, b, c and 4 more" */
export function list(names: Iterable<string>, most = 5): string {
  const all = [...new Set(names)];
  return all.length <= most ? all.join(', ') : `${all.slice(0, most).join(', ')} and ${all.length - most} more`;
}

export function checkModel(document: Document, model: SourceModel, part: Part, masks: ReadonlySet<string> = new Set()): Issue[] {
  const issues: Issue[] = [];
  const error = (code: string, message: string) => issues.push({ level: 'error', code, message });
  const warn = (code: string, message: string) => issues.push({ level: 'warning', code, message });
  const { pieces } = model;

  if (!pieces.length && !model.repeated.length) {
    error('empty', 'The file has no geometry. Check that the objects were visible when it was exported');
    return issues;
  }

  if (part === 'tower') {
    checkSize(pieces, error, warn);
    checkTree(document, pieces, error, warn);
  }

  checkMaterials(document, pieces, warn);

  // Geometry
  checkUvs(pieces, error);
  const total = triangles(pieces) + model.repeated.reduce((sum, r) => sum + triangles(r.pieces) * r.matrices.length, 0);
  if (total > BUDGET[part]) {
    const heaviest = [
      ...pieces.map((p) => ({ name: p.name, count: triangles([p]) })),
      ...model.repeated.map((r) => ({ name: `${r.name} × ${r.matrices.length}`, count: triangles(r.pieces) * r.matrices.length })),
    ].sort((a, b) => b.count - a.count).slice(0, 3).map(({ name, count }) => `${name} (${Math.round(count / 1000)}k)`);
    error('triangles', `${Math.round(total / 1000)}k triangles; the limit is ${BUDGET[part] / 1000}k. Heaviest: ${heaviest.join(', ')}`);
  }

  checkMasks(pieces, masks, error);
  return issues;
}

export type Report = (code: string, message: string) => void;

/** Rules that hold for every model, whatever it is of. */
export function checkMaterials(document: Document, pieces: readonly Piece[], warn: Report): void {
  const root = document.getRoot();
  const bare = pieces.filter((p) => !p.material).map((p) => p.name);
  if (bare.length) warn('no-material', `No material on ${list(bare)}`);
  const unknown = pieces.filter((p) => p.material && p.role === 'unknown').map((p) => p.material!.getName() || '(unnamed)');
  if (unknown.length) {
    warn('unknown-material', `Material prefix not recognised: ${list(unknown)}. Shown as a plain solid. Use ${Object.keys(ROLE_PREFIXES).map((k) => `${k}_`).join(', ')}`);
  }
  for (const material of root.listMaterials()) {
    const name = material.getName();
    const role = pieces.find((p) => p.material === material)?.role;
    const metal = material.getMetallicFactor();
    if (role === 'metal' && metal < 0.5) warn('metal-value', `${name} is a metal but its metallic value is ${metal}. It should be 1`);
    if (role && !['metal', 'interior', 'lamp', 'mirror', 'screen', 'unknown'].includes(role) && metal > 0.5 && !material.getMetallicRoughnessTexture()) {
      warn('metal-value', `${name} is not a metal but its metallic value is ${metal}. It should be 0`);
    }
  }
  for (const extension of root.listExtensionsUsed()) {
    const message = UNSUPPORTED[extension.extensionName];
    if (message) warn('unsupported', message);
    if (extension.extensionName === 'KHR_draco_mesh_compression') {
      warn('compressed', 'The file is already compressed. Export without compression, or quality is lost twice');
    }
  }
  if (root.listAnimations().length) warn('unsupported', 'Animations are ignored');
}

export function checkUvs(pieces: readonly Piece[], error: Report): void {
  const textured = pieces.filter((p) => !p.uv && p.material?.getBaseColorTexture()).map((p) => p.name);
  if (textured.length) error('no-uv', `No UV map, but the material has textures: ${list(textured)}`);
}

function checkSize(pieces: Piece[], error: Report, warn: Report): void {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const { position } of pieces) {
    for (let i = 0; i < position.length; i++) {
      min[i % 3] = Math.min(min[i % 3], position[i]);
      max[i % 3] = Math.max(max[i % 3], position[i]);
    }
  }
  const [w, h, d] = max.map((m, i) => m - min[i]);
  const size = `${w.toFixed(1)} × ${d.toFixed(1)} m and ${h.toFixed(1)} m tall`;
  if (h > 400 || h < 8) {
    error('scale', `The building measures ${size}. Check that the scene is in metres and scale is applied`);
    return;
  }
  if (h < d && h < w && d > 60) error('axes', `The building measures ${size}, so it looks to be lying down. Export with +Y Up`);
  if (Math.abs(min[1]) > 3) warn('origin', `The lowest point is ${min[1].toFixed(1)} m. Ground level should be 0`);
  const centre = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
  if (Math.abs(centre[0]) > w * 0.15 || Math.abs(centre[1]) > d * 0.25) {
    warn('origin', `The plan is centred at ${centre.map((c) => c.toFixed(1)).join(', ')} m. It should be centred on the origin`);
  }
}

function checkTree(document: Document, pieces: Piece[], error: Report, warn: Report): void {
  const nodes = document.getRoot().listNodes();
  const names = nodes.map((n) => n.getName());
  const bad = names.filter((n) => /^(Floor|Unit)_\d+$/i.test(n.replace(/\.\d{3}$/, '')) && !FLOOR_NAME.test(n) && !UNIT_NAME.test(n));
  if (bad.length) error('names', `Names must be exactly Floor_NN or Unit_FFNN: ${list(bad)}`);
  for (const pattern of [FLOOR_NAME, UNIT_NAME]) {
    const found = names.filter((n) => pattern.test(n));
    const twice = found.filter((n, i) => found.indexOf(n) !== i);
    if (twice.length) error('names', `Used more than once: ${list(twice)}`);
  }

  const floors = new Set(names.map((n) => FLOOR_NAME.exec(n)).filter((m) => m !== null).map((m) => Number(m[1])));
  if (!floors.size) {
    error('floors', 'No Floor_NN nodes found. Parent every object to an Empty for its floor; collections are not exported');
    return;
  }
  const missing = Array.from({ length: Math.max(...floors) + 1 }, (_, i) => i).filter((i) => !floors.has(i));
  if (missing.length) error('floors', `Missing ${list(missing.map((f) => `Floor_${String(f).padStart(2, '0')}`))}`);
  if (Math.max(...floors) !== BUILDING.homesFloors) {
    warn('floors', `The model has ${Math.max(...floors)} floors above ground; the website's data has ${BUILDING.homesFloors}`);
  }
  if (!names.includes('Roof')) warn('floors', 'There is no Roof node');

  const loose = pieces.filter((p) => p.floor === null).map((p) => p.name);
  if (loose.length) error('loose', `Not inside any floor: ${list(loose)}`);

  const homes = new Map<string, number | null>();
  for (const node of nodes) {
    const unit = UNIT_NAME.exec(node.getName());
    const floor = FLOOR_NAME.exec(node.getParentNode()?.getName() ?? '');
    if (unit) homes.set(unit[1], floor ? Number(floor[1]) : null);
  }
  const misplaced = [...homes].filter(([id, floor]) => floor !== Number(id.slice(0, 2))).map(([id]) => `Unit_${id}`);
  if (misplaced.length) error('homes', `Not directly inside the floor in their name: ${list(misplaced)}`);
  const known = ALL_HOMES.map((h) => h.id);
  const absent = known.filter((id) => !homes.has(id));
  const extra = [...homes.keys()].filter((id) => !known.includes(id));
  if (absent.length) warn('homes', `In the website's data but not the model: ${list(absent.map((id) => `Unit_${id}`))}`);
  if (extra.length) warn('homes', `In the model but not the website's data: ${list(extra.map((id) => `Unit_${id}`))}`);
}

function checkMasks(pieces: Piece[], masks: ReadonlySet<string>, error: Report): void {
  const masked = pieces.filter((p) => p.mask);
  const absent = masked.filter((p) => !masks.has(p.mask!)).map((p) => p.mask!);
  if (absent.length) error('masks', `Light mask file missing for: ${list(absent)}`);
  const noUv = masked.filter((p) => !p.lightUv).map((p) => p.name);
  if (noUv.length) error('masks', `Set to use a light mask but has no second UV map: ${list(noUv)}`);
  for (const mask of new Set(masked.map((p) => p.mask!))) {
    const group = masked.filter((p) => p.mask === mask && p.lightUv);
    const outside = group.filter((p) => p.lightUv!.some((v) => v < -0.001 || v > 1.001)).map((p) => p.name);
    if (outside.length) error('light-uv', `Light UVs run outside the image: ${list(outside)}`);
    const clash = overlapping(group);
    if (clash.length) error('light-uv', `Light UVs overlap in mask ${mask}: ${list(clash)}`);
  }
}

/** Draws every triangle into a grid and reports pieces that land on cells already taken. */
export function overlapping(pieces: Piece[], size = 1024): string[] {
  const grid = new Int32Array(size * size).fill(-1);
  const clashes = new Map<string, number>();
  let triangle = 0;
  for (const piece of pieces) {
    const uv = piece.lightUv!;
    for (let i = 0; i < piece.index.length; i += 3) {
      triangle += 1;
      const [a, b, c] = [0, 1, 2].map((k) => [uv[piece.index[i + k] * 2] * size, uv[piece.index[i + k] * 2 + 1] * size]);
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-6) continue;
      const span = (k: number) => [
        Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))),
        Math.min(size - 1, Math.ceil(Math.max(a[k], b[k], c[k]))),
      ];
      const [x0, x1] = span(0);
      const [y0, y1] = span(1);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          const u = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / area;
          const v = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / area;
          // Stay clear of edges: neighbours share them legitimately.
          if (u < 0.02 || v < 0.02 || u + v > 0.98) continue;
          if (grid[y * size + x] >= 0) clashes.set(piece.name, (clashes.get(piece.name) ?? 0) + 1);
          grid[y * size + x] = triangle;
        }
      }
    }
  }
  return [...clashes].filter(([, cells]) => cells > 8).map(([name]) => name);
}
