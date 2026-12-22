import { LinearMipmapLinearFilter, NoColorSpace, Texture } from 'three';
import type { RoomLight } from '@/data/apartments/roomSets';
import { fetchBytes } from './fetchBytes';

/** Downloads a room's light map. Its numbers are brightness, not colour, so nothing may correct them on the way. */
export async function loadLight({ url }: RoomLight, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<Texture> {
  const data = await fetchBytes(url, signal, onBytes);
  const image = await createImageBitmap(data, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const texture = new Texture(image);
  texture.colorSpace = NoColorSpace;
  // Light UVs count from the top, like everything else in a GLB.
  texture.flipY = false;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function disposeLight(texture: Texture): void {
  texture.dispose();
  (texture.image as ImageBitmap).close();
}
