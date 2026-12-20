import { BufferAttribute, Mesh, Vector4, type Object3D } from 'three';
import { ROOF_LEVEL } from '@/data/building';
import { HOMES } from '@/data/homes';
import { daylightUniforms } from '@/three/daylight/uniforms';
import type { Extension } from './prepareModel';

/**
 * Lights, greys out and opens up single floors and homes while they all keep
 * sharing one set of materials. Every vertex knows which part it belongs to,
 * and each part has one entry in a uniform array:
 *   x  highlight   y  greyed out   z  opened to the sky
 */
const STOREYS = ROOF_LEVEL + 1;
export const PART_COUNT = STOREYS + HOMES.length;
export const partState = Array.from({ length: PART_COUNT }, () => new Vector4());

export const storeyPart = (floor: number): number => floor;
const HOME_PART = new Map(HOMES.map((home, i) => [home.id, STOREYS + i]));
export const homePart = (id: string): number | undefined => HOME_PART.get(id);

/** Writes each mesh's part onto its vertices, from the floor and unit numbers stored in the file. */
function tagParts(root: Object3D): void {
  const visit = (object: Object3D, inherited: number) => {
    const { floor, unit } = object.userData as { floor?: number; unit?: string };
    const own = (unit !== undefined && homePart(unit)) || (floor !== undefined && unit === undefined ? storeyPart(floor) : undefined);
    const part = own ?? inherited;
    if (object instanceof Mesh && !object.geometry.hasAttribute('_part')) {
      const { count } = object.geometry.getAttribute('position');
      object.geometry.setAttribute('_part', new BufferAttribute(new Float32Array(count).fill(part), 1));
    }
    for (const child of object.children) visit(child, part);
  };
  visit(root, 0);
}

export const PARTS: Extension = {
  key: '-parts',
  setup: tagParts,
  apply(shader, role) {
    shader.uniforms.uParts = { value: partState };
    shader.uniforms.uPartGlow = daylightUniforms.uLampColor;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float _part;\nuniform vec4 uParts[${PART_COUNT}];\nvarying vec4 vPart;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = uParts[int(_part + 0.5)];');
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec4 vPart;\nuniform vec3 uPartGlow;',
    );
    // Runs on the finished colour, before tone mapping.
    const finish = /* glsl */ `
      float grey = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.8, 0.95, 1.0) * grey * 0.5, vPart.y);
    `;
    if (role === 'glass') {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `gl_FragColor += vec4(uPartGlow * 0.4, 0.3) * vPart.x;\n${finish}\n#include <tonemapping_fragment>`,
      );
    } else {
      shader.fragmentShader = shader.fragmentShader
        // With the storeys above gone, the rooms are no longer sealed boxes. Sky
        // light alone would turn them blue; sunlit walls and floors warm it up.
        .replace('reflectedLight.indirectDiffuse *= baked.x;', 'baked.x = mix(baked.x, max(baked.x, 0.6), vPart.z);\nreflectedLight.indirectDiffuse *= baked.x * mix(vec3(1.0), vec3(1.16, 0.98, 0.78), vPart.z);')
        .replace('#include <tonemapping_fragment>', `gl_FragColor.rgb += uPartGlow * (0.05 + diffuseColor.rgb * 0.45) * vPart.x;\n${finish}\n#include <tonemapping_fragment>`);
    }
  },
};
