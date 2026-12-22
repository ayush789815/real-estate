import type { Group, Texture } from 'three';
import type { RoomFile } from '@/data/apartments/roomSets';
import { disposeTree } from '@/three/core/dispose';
import { ROOM } from '@/three/interior/roomMaterials';
import { litRoom, makeProbe, type Probe } from '@/three/interior/roomLight';
import { prepareModel } from '@/three/materials/prepareModel';
import { loadGlb } from './loadGlb';
import { disposeLight, loadLight } from './loadLight';

/** A room file on the GPU, with the light that belongs to it. */
export interface LoadedRoom {
  scene: Group;
  light: Texture | null;
  /** The room's own reflections. Only for rooms with light maps: the others don't know enough about their light. */
  probe: Probe | null;
}

/** Fetches a room and its light side by side. A room whose light can't be had is still worth showing, with simple light. */
export async function loadRoom(file: RoomFile, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<LoadedRoom> {
  const got = { model: 0, light: 0 };
  const count = (part: keyof typeof got) => (bytes: number) => {
    got[part] = bytes;
    onBytes(got.model + got.light);
  };
  const lighting = file.light
    ? loadLight(file.light, signal, count('light')).catch((error: unknown) => {
        if (!signal.aborted) console.warn(`The light map ${file.light?.url} could not be loaded; using simple light`, error);
        return null;
      })
    : null;
  try {
    const { scene } = await loadGlb(file.url, signal, count('model'));
    const light = await lighting;
    const probe = light ? makeProbe() : null;
    prepareModel(scene, light && probe && file.light ? litRoom(light, file.light, probe) : ROOM);
    return { scene, light, probe };
  } catch (error) {
    void lighting?.then((light) => light && disposeLight(light));
    throw error;
  }
}

export function disposeRoom({ scene, light, probe }: LoadedRoom): void {
  disposeTree(scene);
  if (light) disposeLight(light);
  probe?.target?.dispose();
}
