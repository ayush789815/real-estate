import { useEffect } from 'react';
import { Mesh, MeshStandardMaterial, type Object3D } from 'three';
import type { Home } from '@/data/homes';
import { roleOf } from '@/data/materialRoles';
import { shadowRequest } from '@/three/core/frameClock';

/**
 * Makes way for the room files inside the building: hides its own version of
 * one home, keeping the window frames and screens, which belong to the façade.
 * From indoors only the storeys next to this one can be seen, so the others are
 * drawn only for someone out on a balcony. Draws nothing itself.
 */
export function OpenedHome({ root, home, outside }: { root: Object3D; home: Home; outside: boolean }) {
  useEffect(() => {
    const hidden: Object3D[] = [];
    const hide = (object: Object3D) => {
      if (!object.visible) return;
      object.visible = false;
      hidden.push(object);
    };
    const visit = (object: Object3D, floor: number | undefined, unit: string | undefined) => {
      const own = object.userData as { floor?: number; unit?: string; role?: string };
      floor = own.floor ?? floor;
      unit = own.unit ?? unit;
      if (!outside && floor !== undefined && Math.abs(floor - home.floor) > 1) return hide(object);
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) {
        const role = roleOf(object.material.name);
        const ours = unit === home.id && role !== 'metal';
        // Rear windows belong to the storey, and ceilings to the storey above.
        const shared = unit === undefined && ((floor === home.floor && role === 'glass') || (floor === home.floor + 1 && role === 'interior'));
        if (ours || shared) hide(object);
      }
      for (const child of object.children) visit(child, floor, unit);
    };
    visit(root, undefined, undefined);
    shadowRequest.wanted = true;
    return () => {
      for (const object of hidden) object.visible = true;
      shadowRequest.wanted = true;
    };
  }, [root, home, outside]);
  return null;
}
