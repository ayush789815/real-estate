/**
 * Draws the show home's floor plan from its data, so the drawing, the artist's
 * dimensions and the website can't disagree.
 *
 *   npm run plan        writes docs/show-home-plan.svg and .png
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CORNER_BAY } from '../../src/data/apartments/cornerBay.ts';
import { overlap, roomSize, type Doorway, type Rect } from '../../src/data/apartments/plan.ts';

const plan = CORNER_BAY;
const INK = '#17303a';
const GREY = '#4f5d61';
const PAPER = '#d5dcde';
const FLOOR = '#f6f6f2';
const DECK = '#e6e4dc';
const WATER = '#b4c6cc';
const BRONZE = '#755536';

const FRAME = { x0: 3.5, z0: -11.4, x1: 19.4, z1: 13.1 };
const S = 100;
const X = (x: number) => Math.round((x - FRAME.x0) * S);
const Z = (z: number) => Math.round((z - FRAME.z0) * S);

const rect = ([x0, z0, x1, z1]: Rect, style: string) =>
  `<rect x="${X(x0)}" y="${Z(z0)}" width="${X(x1) - X(x0)}" height="${Z(z1) - Z(z0)}" ${style}/>`;
const line = (x0: number, z0: number, x1: number, z1: number, width = 1.5, color = INK) =>
  `<line x1="${X(x0)}" y1="${Z(z0)}" x2="${X(x1)}" y2="${Z(z1)}" stroke="${color}" stroke-width="${width}"/>`;
const text = (x: number, z: number, value: string, size = 24, extra = '') =>
  `<text x="${X(x)}" y="${Z(z)}" font-size="${size}" ${extra}>${value}</text>`;

/** Where each room's name fits between the furniture. */
const LABELS: Record<string, [number, number]> = {
  Foyer: [6.7, -4.2], Hall: [10.5, -2.74], Kitchen: [10.1, 1.08], Dining: [7.0, 6.86], Living: [11.0, 7.1],
  Master: [14.6, 2.62], Dressing: [14.35, 0.5], MasterBath: [14.68, -1.8], Bedroom2: [14.1, -3.98], Bedroom3: [10.25, -4.5],
  CommonBath: [10.63, -1.42], Utility: [8.75, -1.45], Balcony: [8.72, 8.02], MasterBalcony: [14.3, 7.95],
};
const SHORT: Record<string, string> = { CommonBath: 'Bathroom', MasterBath: 'Bathroom', Dressing: 'Dressing', Utility: 'Utility', MasterBalcony: 'Balcony', Balcony: 'Balcony', Hall: 'Hall', Dining: 'Dining' };

function opening({ gap, kind, pocket, rooms, id }: Doorway): string {
  if (kind === 'open') return '';
  const [x0, z0, x1, z1] = gap;
  const width = x1 - x0;
  const mid = (z0 + z1) / 2;
  const out = [rect(gap, `fill="${FLOOR}"`)];
  const slide = width * (pocket === 'west' ? -0.55 : 0.55);
  if (kind === 'pocket') out.push(rect([x0 + slide, mid - 0.02, x1 + slide, mid + 0.02], `fill="${FLOOR}" stroke="${INK}" stroke-width="2"`));
  else if (kind === 'sliding') out.push(rect([x0, z0, (x0 + x1) / 2 + 0.05, mid], `fill="#fff" stroke="${INK}" stroke-width="2"`), rect([(x0 + x1) / 2 - 0.05, mid, x1, z1], `fill="#fff" stroke="${INK}" stroke-width="2"`));
  else {
    // Doors open into the room, against the nearest side wall.
    const down = id === 'Entrance' || rooms[1] === 'Dressing';
    const z = down ? z1 : z0;
    const end = down ? z + width : z - width;
    out.push(line(x0, z, x0, end, 4));
    out.push(`<path d="M${X(x0)} ${Z(end)} A${width * S} ${width * S} 0 0 ${down ? 0 : 1} ${X(x1)} ${Z(z)}" fill="none" stroke="${INK}" stroke-width="1.2"/>`);
  }
  return out.join('');
}

/** A chain of measurements along one side. */
function chain(points: number[], at: number, vertical: boolean): string {
  const out = [vertical ? line(at, points[0], at, points.at(-1)!) : line(points[0], at, points.at(-1)!, at)];
  points.forEach((p, i) => {
    out.push(vertical ? line(at - 0.08, p, at + 0.08, p) : line(p, at - 0.08, p, at + 0.08));
    if (!i) return;
    const mid = (p + points[i - 1]) / 2;
    const value = (p - points[i - 1]).toFixed(2);
    out.push(
      vertical
        ? `<text transform="translate(${X(at - 0.1)} ${Z(mid)}) rotate(-90)" font-size="21" text-anchor="middle">${value}</text>`
        : text(mid, at - 0.1, value, 21, 'text-anchor="middle"'),
    );
  });
  return out.join('');
}

const symbols = (): string => {
  const thin = `fill="none" stroke="${INK}" stroke-width="1.4"`;
  const out: string[] = [];
  for (const { id, area, walkable } of plan.items) {
    const [x0, z0, x1, z1] = area;
    const w = x1 - x0;
    const d = z1 - z0;
    const soft = /Sofa|Armchair|Stool|Chair|Seat|Lounger/.test(id);
    const bath = /_Bath$|Toilet/.test(id);
    out.push(rect(area, `fill="${/Planter/.test(id) ? '#a9b795' : walkable ? '#dfe7e8' : '#fff'}" stroke="${INK}" stroke-width="1.8" rx="${bath ? Math.min(w, d) * 42 : soft ? 12 : 2}"`));
    if (/_Bed$/.test(id)) {
      const west = x0 < 13;
      const head = west && id !== 'Bedroom3_Bed' ? x0 : x1 - 0.5;
      out.push(rect([head + 0.05, z0 + 0.1, head + 0.45, (z0 + z1) / 2 - 0.05], `${thin} rx="8"`), rect([head + 0.05, (z0 + z1) / 2 + 0.05, head + 0.45, z1 - 0.1], `${thin} rx="8"`));
      const fold = head === x0 ? x0 + 0.65 : x1 - 0.65;
      out.push(line(fold, z0, fold, z1, 1.4));
    } else if (id === 'Living_Sofa') out.push(rect([x0 + 0.22, z0 + 0.2, x1, z1 - 0.2], thin));
    else if (walkable) out.push(line(x0, z0, x1, z1, 0.8), line(x0, z1, x1, z0, 0.8));
    else if (/Wardrobe|Coats|Storage/.test(id)) {
      const [a, b, c, e] = w > d ? [x0, (z0 + z1) / 2, x1, (z0 + z1) / 2] : [(x0 + x1) / 2, z0, (x0 + x1) / 2, z1];
      out.push(line(a, b, c, e, 1.2));
    } else if (id === 'Kitchen_Hob') for (const [a, b] of [[10.3, 0.13], [10.7, 0.13], [10.3, 0.38], [10.7, 0.38]]) out.push(`<circle cx="${X(a)}" cy="${Z(b)}" r="9" ${thin}/>`);
    else if (id === 'Kitchen_Island') out.push(rect([9.3, 1.75, 9.95, 2.15], `${thin} rx="5"`));
    else if (/Vanity/.test(id)) for (const at of d > 1.3 ? [0.28, 0.72] : [0.5]) out.push(`<ellipse cx="${X(x0 + w * 0.5)}" cy="${Z(z0 + d * at)}" rx="15" ry="21" ${thin}/>`);
  }
  return out.join('');
};

const labels = plan.rooms.map((room) => {
  const [x, z] = LABELS[room.id];
  const small = ['CommonBath', 'Utility', 'Hall', 'MasterBath', 'Dressing', 'Balcony', 'MasterBalcony', 'Dining', 'Bedroom3'].includes(room.id);
  const size = small ? 23 : 29;
  return text(x, z, SHORT[room.id] ?? room.name, size, 'text-anchor="middle" font-weight="600"') + text(x, z + 0.27, `${roomSize(room).toFixed(1)} m²`, small ? 20 : 23, `text-anchor="middle" fill="${GREY}"`);
});

const inside = plan.rooms.filter((r) => !r.outside).reduce((sum, r) => sum + roomSize(r), 0);
const solid = plan.walls.filter((w) => !plan.doorways.some((d) => overlap(d.gap, w) >= (w[2] - w[0]) * (w[3] - w[1]) - 1e-6));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${X(FRAME.x1)} ${Z(FRAME.z1)}" font-family="Ysabeau, 'Gill Sans', 'Avenir Next', sans-serif" fill="${INK}">
<title>Proposed floor plan for homes ${plan.homes.join(', ')}</title>
<defs><pattern id="core" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="16" stroke="${GREY}" stroke-width="2"/></pattern></defs>
<rect width="100%" height="100%" fill="${PAPER}"/>
${rect([FRAME.x0, 11.35, FRAME.x1, FRAME.z1], `fill="${WATER}"`)}
${rect([4.6, -9.6, 8.5, -7.65], `fill="url(#core)" stroke="${GREY}" stroke-width="2"`)}
${rect([4.75, -8.85, 8.35, -8.35], `fill="${PAPER}"`)}${text(6.55, -8.52, 'Lift and stair core', 24, 'text-anchor="middle"')}
${plan.rooms.flatMap((r) => r.area.map((a) => rect(a, `fill="${r.outside ? DECK : FLOOR}" shape-rendering="crispEdges"`))).join('')}
${solid.map((w) => rect(w, `fill="${INK}"`)).join('')}
${plan.doorways.filter((d) => d.kind !== 'sliding').map(opening).join('')}
${plan.glass.map((g) => rect(g, `fill="#fff" stroke="${BRONZE}" stroke-width="3"`)).join('')}
${plan.doorways.filter((d) => d.kind === 'sliding').map(opening).join('')}
${plan.railings.map((r) => rect(r, `fill="${BRONZE}"`)).join('')}
${symbols()}
${labels.join('')}
${text(10.98, 8.6, 'Bay', 24, 'text-anchor="middle" font-weight="600"')}
${rect([6, -8.08, 7.2, -7.7], `fill="${PAPER}"`)}${text(6.6, -7.82, 'Entrance', 22, 'text-anchor="middle"')}
${chain([5.62, 8.5, 12.04, 16.35], -10.05, false)}
${chain([-7.35, -3.52, -2.2, -0.08, 1.87, 7.43], 4.6, true)}
${chain([5.62, 9.35, 12.65, 16.5, 17.77], 10.95, false)}
${text(11.4, 12.2, 'Harbour, south', 30, 'text-anchor="middle"')}
<g transform="translate(${X(18.7)} ${Z(-9.9)})"><path d="M0 -42 L13 14 L0 4 L-13 14 Z"/><text y="44" font-size="24" text-anchor="middle">N</text></g>
${text(3.95, -10.85, `Homes ${plan.homes.join(', ')}: proposed floor plan ${plan.revision}`, 40)}
${text(3.95, -10.47, `${inside.toFixed(0)} m² of rooms. Accepted by the client for the walkthrough; not an architect’s drawing. All measurements in metres.`, 24, `fill="${GREY}"`)}
${line(3.95, 12.65, 5.95, 12.65, 5)}${line(3.95, 12.55, 3.95, 12.75, 3)}${line(5.95, 12.55, 5.95, 12.75, 3)}${text(6.1, 12.72, '2 m', 24)}
</svg>
`;

const out = (name: string) => fileURLToPath(new URL(`../../../docs/${name}`, import.meta.url));
await writeFile(out('show-home-plan.svg'), svg);
await sharp(Buffer.from(svg), { density: 96 }).png({ palette: true }).toFile(out('show-home-plan.png'));
console.log(`Drew ${plan.rooms.length} rooms, ${inside.toFixed(1)} m² inside: docs/show-home-plan.svg and .png`);
