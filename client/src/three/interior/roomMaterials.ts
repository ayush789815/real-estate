import { Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import type { Extension } from '@/three/materials/prepareModel';

function setup(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    // The harbour lies far below the windows and never mirrors a room.
    object.layers.set(UNREFLECTED_LAYER);
    for (const material of [object.material].flat()) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      // A room's finishes lie exactly on the building's own walls and slabs. Drawn
      // a hair closer, they win instead of flickering.
      material.polygonOffset = true;
      material.polygonOffsetFactor = -1;
      material.polygonOffsetUnits = -4;
    }
  });
}

/**
 * Light from the sky reaches most of a room by way of its walls, so it arrives
 * without the sky's colour or direction. For rooms that come without light maps; see `roomLight.ts` for the others.
 */
export const ROOM: Extension = {
  key: '-room',
  setup,
  close: true,
  apply(shader, role) {
    if (role === 'glass') return;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_maps>',
      /* glsl */ `#include <lights_fragment_maps>
      iblIrradiance = mix(iblIrradiance, vec3(dot(iblIrradiance, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.05, 1.0, 0.93), 0.85);`,
    );
  },
};
