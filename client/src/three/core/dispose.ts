import { InstancedMesh, Mesh, Texture, type Material, type Object3D } from 'three';

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) {
      value.dispose();
      (value.image as { close?: () => void } | null)?.close?.();
    }
  }
  material.dispose();
}

/** Releases every GPU resource held by an object tree. */
export function disposeTree(root: Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object instanceof InstancedMesh) object.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach(disposeMaterial);
  });
}
