import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { isRoomFile, type RoomFileId } from '../../src/data/apartments/roomFiles.ts';
import type { RoomLight } from '../../src/data/apartments/roomSets.ts';
import type { Issue } from '../model/check.ts';
import { LIGHT_KINDS } from './check.ts';

type Kind = (typeof LIGHT_KINDS)[number];
/** How many times brighter than true each picture was baked, from light/strength.json. 1 when it isn't there. */
export type Strengths = Partial<Record<RoomFileId, Partial<Record<Kind, number>>>>;

const MOST_PIXELS = 2048;
/** The brightest few pixels, right at a lamp, would cost every other one its accuracy. */
const CLIPPED = 0.0005;

export interface LightPicture {
  size: number;
  /** Brightness of every pixel, where 1 is a white surface in the open. */
  values: Float32Array;
  /** The average colour, at a brightness of 1. */
  tint: [number, number, number];
}

export async function readStrengths(folder: string): Promise<Strengths> {
  const path = `${folder}/strength.json`;
  if (!existsSync(path)) return {};
  const strengths = JSON.parse(await readFile(path, 'utf8')) as Strengths;
  for (const [file, kinds] of Object.entries(strengths)) {
    if (!isRoomFile(file)) throw new Error(`strength.json: ${file} is not a room file`);
    for (const [kind, value] of Object.entries(kinds)) {
      if (!LIGHT_KINDS.includes(kind as Kind) || !(value > 0)) throw new Error(`strength.json: ${file} ${kind} must be sky, sun or lamps with a number above 0`);
    }
  }
  return strengths;
}

/** Reads one baked picture. `strength` is how much brighter than true it was baked. */
export async function readLightPicture(path: string, strength = 1): Promise<LightPicture & { width: number; height: number; deep: boolean }> {
  const { width, height, depth } = await sharp(path).metadata();
  const deep = depth === 'ushort';
  const size = Math.min(MOST_PIXELS, width);
  let image = sharp(path).removeAlpha().toColourspace(deep ? 'rgb16' : 'srgb');
  if (size < width) image = image.resize(size, size, { fit: 'fill', kernel: 'linear' });
  const { data, info } = await image.raw({ depth: deep ? 'ushort' : 'uchar' }).toBuffer({ resolveWithObject: true });
  const raw = deep ? new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2) : data;
  const full = (deep ? 65535 : 255) * strength;
  const values = new Float32Array(info.width * info.height);
  const sum = [0, 0, 0];
  for (let i = 0; i < values.length; i++) {
    const [r, g, b] = [0, 1, 2].map((k) => raw[i * info.channels + Math.min(k, info.channels - 1)] / full);
    values[i] = r * 0.2126 + g * 0.7152 + b * 0.0722;
    [sum[0], sum[1], sum[2]] = [sum[0] + r, sum[1] + g, sum[2] + b];
  }
  const bright = sum[0] * 0.2126 + sum[1] * 0.7152 + sum[2] * 0.0722 || 1;
  return { width, height, deep, size, values, tint: sum[0] + sum[1] + sum[2] ? [sum[0] / bright, sum[1] / bright, sum[2] / bright] : [1, 1, 1] };
}

/** Reads the three pictures of a file and says what is wrong with them. */
export async function readLight(folder: string, file: RoomFileId, strengths: Strengths): Promise<{ pictures: Record<Kind, LightPicture>; issues: Issue[] }> {
  const issues: Issue[] = [];
  const read = await Promise.all(LIGHT_KINDS.map((kind) => readLightPicture(`${folder}/${file}_${kind}.png`, strengths[file]?.[kind])));
  if (new Set(read.flatMap((p) => [p.width, p.height])).size > 1) issues.push({ level: 'error', code: 'light', message: 'The three light maps must be square and the same size' });
  const shallow = LIGHT_KINDS.filter((_, i) => !read[i].deep).map((k) => `${file}_${k}.png`);
  if (shallow.length) issues.push({ level: 'warning', code: 'light', message: `Only 8 bits deep, which shows as bands in dark corners: ${shallow.join(', ')}` });
  const dark = LIGHT_KINDS.filter((_, i) => !read[i].values.some((v) => v > 0)).map((k) => `${file}_${k}.png`);
  if (dark.length) issues.push({ level: 'warning', code: 'light', message: `Completely black: ${dark.join(', ')}` });
  const [sky, sun, lamps] = read;
  return { pictures: { sky, sun, lamps }, issues };
}

/**
 * Puts the brightness of all three in one picture: sky in red, sun in green,
 * lamps in blue. That is a third of the memory, and the website can mix them
 * for any hour. Square roots give dark corners most of the 256 steps.
 */
export async function packLight(pictures: Record<Kind, LightPicture>): Promise<{ image: Buffer; size: number; scale: RoomLight['scale']; tint: RoomLight['tint'] }> {
  const { size } = pictures.sky;
  const pixels = new Uint8Array(size * size * 3);
  const scale = LIGHT_KINDS.map((kind, k) => {
    const { values } = pictures[kind];
    const most = Float32Array.from(values).sort()[Math.floor((values.length - 1) * (1 - CLIPPED))] || 1;
    for (let i = 0; i < values.length; i++) pixels[i * 3 + k] = Math.round(Math.sqrt(Math.min(1, values[i] / most)) * 255);
    return round(most);
  }) as RoomLight['scale'];
  // Lossless: ordinary compression blurs colour, and here each colour is a light of its own.
  const image = await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).webp({ lossless: true, effort: 6 }).toBuffer();
  return { image, size, scale, tint: LIGHT_KINDS.map((k) => pictures[k].tint.map(round)) as RoomLight['tint'] };
}

const round = (v: number) => Number(v.toPrecision(5));

/** Writes a file's light for the website, or clears away what an earlier import left. */
export async function writeLight(folder: string, base: string, file: RoomFileId, pictures: Record<Kind, LightPicture> | null): Promise<RoomLight | undefined> {
  const path = `${folder}/${file}_light.webp`;
  await rm(path, { force: true });
  if (!pictures) return undefined;
  const { image, size, scale, tint } = await packLight(pictures);
  await writeFile(path, image);
  const hash = createHash('sha1').update(image).digest('hex').slice(0, 8);
  return { url: `${base}/${file}_light.webp?v=${hash}`, bytes: image.byteLength, size, scale, tint };
}
