import { ShaderChunk, Vector3, type Texture, type WebGLCubeRenderTarget } from 'three';
import type { MaterialRole } from '@/data/materialRoles';
import type { RoomLight } from '@/data/apartments/roomSets';
import { daylightUniforms as u } from '@/three/daylight/uniforms';
import type { Extension, Shader } from '@/three/materials/prepareModel';
import { ROOM } from './roomMaterials';

/** What a room looks like from its middle, for its own surfaces to reflect. */
export interface Probe {
  target: WebGLCubeRenderTarget | null;
  /** 1 once it has been captured. */
  uProbe: { value: number };
  /** Where it was captured, and the walls around it. */
  uProbeAt: { value: Vector3 };
  uProbeMin: { value: Vector3 };
  uProbeMax: { value: Vector3 };
}

export const makeProbe = (): Probe => ({
  target: null,
  uProbe: { value: 0 },
  uProbeAt: { value: new Vector3() },
  uProbeMin: { value: new Vector3() },
  uProbeMax: { value: new Vector3() },
});

/** These give light, let it through or send it straight back, so what falls on them doesn't show. */
const UNLIT = new Set<MaterialRole>(['glass', 'lamp', 'mirror', 'screen', 'water']);

/**
 * Eyes and cameras get used to the colour of the light around them, though never
 * quite: a room under a blue sky or a warm lamp keeps only part of the cast. 0
 * takes it out completely, 1 leaves it as measured.
 */
const SKY_CAST = 0.45;
const LAMP_CAST = 0.55;
/** Rooms are far dimmer than the view outside. Real eyes even that out; this does part of it. */
const DAY_GAIN = 1.25;
const LAMP_GAIN = 0.62;
/** A show home has its lamps on by day too, or rooms without a window would be black. Full strength is 1, in the evening. */
const DAY_LAMPS = 0.5;

/** Swaps text in a shader, and says so when an update of three.js has moved it. */
function swap(source: string, from: string, to: string): string {
  if (!source.includes(from)) console.error(`Room light: “${from}” is no longer in the shader`);
  return source.replace(from, to);
}

/** Reflections are captured from one point. This turns each one towards the wall it would really come from. */
const BOXED = swap(
  ShaderChunk.envmap_physical_pars_fragment,
  'envMapRotation * reflectVec',
  'envMapRotation * alongWalls(reflectVec)',
);

function addProbe(shader: Shader, probe: Probe): void {
  const { uProbe, uProbeAt, uProbeMin, uProbeMax } = probe;
  Object.assign(shader.uniforms, { uProbe, uProbeAt, uProbeMin, uProbeMax });
  shader.vertexShader = swap(shader.vertexShader, '#include <common>', '#include <common>\nvarying vec3 vRoomPosition;');
  shader.vertexShader = swap(shader.vertexShader, '#include <project_vertex>', '#include <project_vertex>\nvRoomPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = swap(
    shader.fragmentShader,
    '#include <envmap_physical_pars_fragment>',
    /* glsl */ `
    uniform float uProbe;
    uniform vec3 uProbeAt;
    uniform vec3 uProbeMin;
    uniform vec3 uProbeMax;
    varying vec3 vRoomPosition;
    vec3 alongWalls(vec3 ray) {
      vec3 safe = mix(vec3(1e-5), ray, step(1e-5, abs(ray)));
      vec3 reach = max((uProbeMax - vRoomPosition) / safe, (uProbeMin - vRoomPosition) / safe);
      vec3 there = vRoomPosition + ray * max(0.0, min(min(reach.x, reach.y), reach.z)) - uProbeAt;
      return mix(ray, normalize(there), uProbe);
    }
    ${BOXED}`,
  );
}

function addLightMap(shader: Shader, texture: Texture, { scale, tint }: RoomLight): void {
  const { uZenith, uHorizon, uGround, uSunColor } = u;
  const tints = scale.map((s, i) => new Vector3(...tint[i]).multiplyScalar(s));
  Object.assign(shader.uniforms, { tRoomLight: { value: texture }, uRoomLight: { value: tints }, uZenith, uHorizon, uGround, uSunColor });
  shader.vertexShader = swap(
    shader.vertexShader,
    '#include <common>',
    /* glsl */ `#include <common>
    #ifndef USE_UV1
      attribute vec2 uv1;
    #endif
    varying vec2 vRoomLightUv;`,
  );
  shader.vertexShader = swap(shader.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvRoomLightUv = uv1;');
  shader.fragmentShader = swap(
    shader.fragmentShader,
    '#include <common>',
    /* glsl */ `#include <common>
    uniform sampler2D tRoomLight;
    uniform vec3 uRoomLight[3];
    uniform vec3 uZenith;
    uniform vec3 uHorizon;
    uniform vec3 uGround;
    uniform vec3 uSunColor;
    varying vec2 vRoomLightUv;
    vec3 settled(vec3 light, float keep) {
      return mix(vec3(dot(light, vec3(0.2126, 0.7152, 0.0722))), light, keep);
    }`,
  );
  // The simple lamplight stored in each corner is only for rooms without a map.
  shader.fragmentShader = swap(shader.fragmentShader, 'vec2 baked = vBake.xy;', 'vec2 baked = vec2(vBake.x, 0.0);');
  shader.fragmentShader = swap(
    shader.fragmentShader,
    'reflectedLight.indirectDiffuse *= baked.x;',
    /* glsl */ `
      vec3 arriving = texture2D(tRoomLight, vRoomLightUv).rgb;
      arriving *= arriving;
      // Through a window comes a little high sky, mostly horizon, and what the harbour sends up.
      vec3 outside = uZenith * 0.25 + uHorizon * 0.5 + uGround * 0.25;
      reflectedLight.indirectDiffuse = material.diffuseContribution * (
        arriving.r * uRoomLight[0] * settled(outside, ${SKY_CAST}) * ${DAY_GAIN} +
        arriving.g * uRoomLight[1] * uSunColor * ${DAY_GAIN} +
        arriving.b * uRoomLight[2] * settled(uLampColor, ${LAMP_CAST}) * max(uLamps, ${DAY_LAMPS}) * ${LAMP_GAIN});
      // A captured room already has its dark corners in it.
      baked.x = mix(baked.x, 1.0, uProbe);`,
  );
}

/** Light baked by the artist, mixed for the hour, and the room's own reflections. Direct sun stays live. */
export const litRoom = (texture: Texture, light: RoomLight, probe: Probe): Extension => ({
  key: (role) => (role === 'lamp' ? '-room-lamp' : UNLIT.has(role) ? '-room-probe' : '-room-lit'),
  setup: ROOM.setup,
  close: true,
  apply(shader, role) {
    addProbe(shader, probe);
    if (!UNLIT.has(role)) addLightMap(shader, texture, light);
    else if (role === 'lamp') shader.fragmentShader = swap(shader.fragmentShader, 'smoothstep(vBake.z, vBake.z + 0.05, uLamps)', `max(uLamps, ${DAY_LAMPS})`);
  },
});
