/**
 * Writes the hero's cameras as a GLB to import into Blender, so the artist can
 * review their work from exactly where visitors will see it.
 *
 *   npm run model:cameras
 */
import { Document, NodeIO } from '@gltf-transform/core';
import { fileURLToPath } from 'node:url';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { LANDSCAPE } from '../src/data/heroShots.ts';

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
