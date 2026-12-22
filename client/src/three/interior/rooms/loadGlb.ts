import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { draco } from '@/three/core/useModel';
import { fetchBytes } from './fetchBytes';

const loader = new GLTFLoader().setDRACOLoader(draco);

export async function loadGlb(url: string, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<GLTF> {
  const data = await fetchBytes(url, signal, onBytes);
  return loader.parseAsync(await data.arrayBuffer(), '');
}
