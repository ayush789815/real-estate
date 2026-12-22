import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Matrix4, Mesh, PlaneGeometry, Vector3, type Object3D } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { roleOf } from '@/data/materialRoles';
import { useExperience } from '@/store/experience';
import { offscreen } from '@/three/core/frameClock';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { QUALITY } from '@/three/core/quality';

/** Where a flat mesh stands, which way it faces and how large it is. */
function planeOf(mesh: Mesh): { matrix: Matrix4; width: number; height: number } {
  mesh.updateWorldMatrix(true, false);
  const { position, normal } = mesh.geometry.attributes;
  const facing = new Vector3();
  const v = new Vector3();
  for (let i = 0; i < normal.count; i++) facing.add(v.fromBufferAttribute(normal, i));
  facing.transformDirection(mesh.matrixWorld);
  const up = Math.abs(facing.y) > 0.9 ? new Vector3(0, 0, -1) : new Vector3(0, 1, 0);
  const across = new Vector3().crossVectors(up, facing).normalize();
  up.crossVectors(facing, across);
  const [min, max] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    const here = new Vector3(v.dot(across), v.dot(up), v.dot(facing));
    min.min(here);
    max.max(here);
  }
  const centre = new Vector3().addScaledVector(across, (min.x + max.x) / 2).addScaledVector(up, (min.y + max.y) / 2).addScaledVector(facing, max.z);
  return { matrix: new Matrix4().makeBasis(across, up, facing).setPosition(centre), width: max.x - min.x, height: max.y - min.y };
}

/** The largest flat mirror in a room. */
function mirrorIn(room: Object3D): Mesh | null {
  let found: Mesh | null = null;
  let most = 0;
  room.traverse((object) => {
    if (!(object instanceof Mesh) || Array.isArray(object.material) || roleOf((object.material as { name: string }).name) !== 'mirror') return;
    const { width, height } = planeOf(object);
    if (width * height > most) [found, most] = [object, width * height];
  });
  return found;
}

/**
 * A mirror that shows the room as it is from where the visitor stands. It draws
 * the scene a second time, so it exists only while someone is in the room;
 * until then, and on slow devices, the mirror shows the room's captured reflections.
 */
export function RoomMirror({ room }: { room: Object3D }) {
  const scene = useThree((s) => s.scene);
  const { reflection } = QUALITY[useExperience((s) => s.quality)];

  useEffect(() => {
    const original = reflection > 0 ? mirrorIn(room) : null;
    if (!original) return undefined;
    const { matrix, width, height } = planeOf(original);
    const mirror = new Reflector(new PlaneGeometry(width, height), {
      // The picture covers the whole view, whatever the size of the mirror.
      textureWidth: Math.round(reflection * 1.6),
      textureHeight: reflection,
      clipBias: 0.001,
      multisample: 2,
      // Silvered glass gives back a little less than it gets.
      color: '#7a7c7b',
    });
    matrix.decompose(mirror.position, mirror.quaternion, mirror.scale);
    mirror.layers.set(UNREFLECTED_LAYER);
    const draw = mirror.onBeforeRender;
    mirror.onBeforeRender = function (...args) {
      if (offscreen.busy) return;
      mirror.getReflectionCamera(args[2]).layers.mask = args[2].layers.mask;
      // The harbour keeps the picture it has.
      offscreen.busy = true;
      try {
        draw.apply(this, args);
      } finally {
        offscreen.busy = false;
      }
    };
    original.visible = false;
    scene.add(mirror);
    return () => {
      scene.remove(mirror);
      original.visible = true;
      mirror.geometry.dispose();
      mirror.dispose();
    };
  }, [room, scene, reflection]);

  return null;
}
