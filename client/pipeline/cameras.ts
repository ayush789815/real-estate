/**
 * Writes files to import into Blender: the hero's cameras, so the artist can
 * review their work from exactly where visitors will see it, and the sun as it
 * stands for the light bakes of the rooms.
 *
 *   npm run model:cameras
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { KHRLightsPunctual } from '@gltf-transform/extensions';
import { fileURLToPath } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { LANDSCAPE } from '../src/data/heroShots.ts';
import { SUN_BAKE_HOUR } from '../src/data/sunPath.ts';
import { sunDirection } from '../src/three/daylight/sun.ts';

const NAMES = ['View_A_Across_The_Water', 'View_B_Near_Corner', 'View_C_Along_The_Front', 'View_D_Dusk'];
const ASPECT = 1440 / 860;

const doc = new Document();
const scene = doc.createScene('Hero views');
for (const [i, shot] of LANDSCAPE.entries()) {
  const [from, to] = [new Vector3(...shot.position), new Vector3(...shot.target)];
  const turn = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(from, to, new Vector3(0, 1, 0)));
  const camera = doc.createCamera(NAMES[i]).setType('perspective').setYFov((shot.fov * Math.PI) / 180).setAspectRatio(ASPECT).setZNear(0.5).setZFar(6000);
  scene.addChild(doc.createNode(NAMES[i]).setTranslation(shot.position).setRotation([turn.x, turn.y, turn.z, turn.w]).setCamera(camera));
}
const path = fileURLToPath(new URL('../../docs/hero-cameras.glb', import.meta.url));
await new NodeIO().write(path, doc);
console.log(`Wrote ${LANDSCAPE.length} cameras to docs/hero-cameras.glb`);

const rooms = new Document();
const lights = rooms.createExtension(KHRLightsPunctual);
// A light shines along its own -Z.
const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), sunDirection(SUN_BAKE_HOUR));
const sun = lights.createLight('Sun').setType('directional').setIntensity(1);
rooms.createScene('Sun for the light bakes').addChild(rooms.createNode('Sun_1030').setTranslation([12, 40, 10]).setRotation([turn.x, turn.y, turn.z, turn.w]).setExtension('KHR_lights_punctual', sun));
await new NodeIO().registerExtensions([KHRLightsPunctual]).write(fileURLToPath(new URL('../../docs/interior-sun.glb', import.meta.url)), rooms);
console.log(`Wrote the sun at ${SUN_BAKE_HOUR} h to docs/interior-sun.glb`);
