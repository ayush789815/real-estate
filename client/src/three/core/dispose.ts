import { InstancedMesh, Mesh, Texture, type Material, type Object3D } from 'three';
import { releaseTexture } from './sharedTextures';

function disposeMaterial(material: Material): void {
  for (const value of Object.values(material)) {
    if (value instanceof Texture) {
      releaseTexture(value);
    }
  }
  material.dispose();
}

/** Releases every GPU resource held by an object tree. */
export function disposeTree(root: Object3D): void {
  const materials = new Set<Material>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (object instanceof InstancedMesh) object.dispose();
    for (const material of [object.material].flat()) materials.add(material);
  });
  materials.forEach(disposeMaterial);
}
