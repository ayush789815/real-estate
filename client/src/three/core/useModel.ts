import { useLoader } from '@react-three/fiber';
import { useEffect } from 'react';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { markLoaded, useLoading } from '@/store/loading';
import { disposeTree } from './dispose';

export const draco = new DRACOLoader().setDecoderPath('/draco/');
const configure = (loader: GLTFLoader) => {
  loader.setDRACOLoader(draco);
};

const users = new Map<string, number>();
/** Keeps a model briefly after its last use, so remounts and route changes don't refetch it. */
const GRACE_MS = 4000;

/** Loads a Draco-compressed GLB, reports byte progress, and frees it once nothing uses it. */
export function useModel(url: string): GLTF {
  const gltf = useLoader(GLTFLoader, url, configure, (event) => {
    useLoading.getState().report(url, event.loaded);
  });

  useEffect(() => {
    markLoaded(url);
    users.set(url, (users.get(url) ?? 0) + 1);
    return () => {
      users.set(url, (users.get(url) ?? 1) - 1);
      window.setTimeout(() => {
        if (users.get(url)) return;
        users.delete(url);
        useLoader.clear(GLTFLoader, url);
        disposeTree(gltf.scene);
      }, GRACE_MS);
    };
  }, [url, gltf]);

  return gltf;
}
