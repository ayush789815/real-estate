import {
  BufferAttribute,
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  Texture,
  type BufferGeometry,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { MASK_LAMP_RANGE, roleOf, type MaterialRole } from '@/data/materialRoles';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { DEVICE } from '@/three/core/quality';
import { fitTexture, shareTexture } from '@/three/core/sharedTextures';
import { daylightUniforms as u } from '@/three/daylight/uniforms';

export type Shader = WebGLProgramParametersWithUniforms;

/**
 * The asset pipeline stores three values per vertex in `_bake`:
 *   x  sky visibility, 0 (sealed) to 1 (open)
 *   y  light received from nearby lamps
 *   z  the point in the evening when those lamps switch on
 *
 * A model with light masks from Blender overrides x and y with the red and
 * green of its occlusion texture, which can hold far finer shading.
 */
function addBakedLight(shader: Shader): void {
  shader.uniforms.uLamps = u.uLamps;
  shader.uniforms.uLampColor = u.uLampColor;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 _bake;\nvarying vec3 vBake;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake = _bake;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uLamps;\nuniform vec3 uLampColor;\nvarying vec3 vBake;')
    .replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `#include <emissivemap_fragment>
      vec2 baked = vBake.xy;
      #ifdef USE_AOMAP
        baked = texture2D(aoMap, vAoMapUv).rg * vec2(1.0, ${MASK_LAMP_RANGE.toFixed(1)});
      #endif
      totalEmissiveRadiance += diffuseColor.rgb * uLampColor * baked.y * smoothstep(vBake.z, vBake.z + 0.05, uLamps) * 0.8;`,
    )
    .replace(
      '#include <aomap_fragment>',
      /* glsl */ `
      reflectedLight.indirectDiffuse *= baked.x;
      reflectedLight.indirectSpecular *= mix(0.12, 1.0, smoothstep(0.05, 0.75, baked.x));`,
    );
}

/** Leaves and grass: lit as a soft volume, glowing when the sun is behind them, moving in the wind. */
function addFoliage(shader: Shader): void {
  shader.uniforms.uTime = u.uTime;
  shader.uniforms.uSunDirection = u.uSunDirection;
  shader.uniforms.uSunColor = u.uSunColor;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime;')
    .replace(
      'vBake = _bake;',
      /* glsl */ `vBake = _bake;
      vec3 root = vec3(0.0);
      #ifdef USE_INSTANCING
        root = instanceMatrix[3].xyz;
      #endif
      float phase = uTime * 1.3 + root.x * 0.35 + root.z * 0.2 + position.y * 0.5;
      float sway = (sin(phase) + 0.5 * sin(phase * 2.3 + position.x)) * 0.012 * clamp(position.y * 0.6, 0.0, 3.0);
      transformed.x += sway;
      transformed.z += sway * 0.6;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uSunDirection;\nuniform vec3 uSunColor;')
    // Cards are two-sided; keep the crown's outward normals on both faces.
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);\nnonPerturbedNormal = normal;')
    .replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
      vec3 sunView = normalize((viewMatrix * vec4(uSunDirection, 0.0)).xyz);
      float through = pow(max(dot(normalize(vViewPosition), -sunView), 0.0), 3.0);
      // Leaves this small would sparkle; keep only a hint of sheen.
      reflectedLight.directSpecular *= 0.15;
      reflectedLight.indirectSpecular *= 0.1;
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * uSunColor * through * 0.16 * vBake.x;`,
    );
}

/**
 * Glass that keeps its reflections while staying clear. Ordinary transparency
 * fades the reflection along with the tint; here the tint is blended and the
 * reflection is added on top at full strength.
 */
function addGlass(shader: Shader): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGlassPosition;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlassPosition = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGlassPosition;')
    .replace(
      '#include <normal_fragment_maps>',
      /* glsl */ `#include <normal_fragment_maps>
      // Float glass is never perfectly flat; large panes bend their reflections slightly.
      vec3 wobble = sin(vGlassPosition.yzx * 1.7 + vGlassPosition.zxy * 0.9) * 0.006;
      normal = normalize(normal + (viewMatrix * vec4(wobble, 0.0)).xyz);`,
    )
    .replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      vec3 mirror = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
      float facing = saturate(dot(normal, normalize(vViewPosition)));
      float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
      float cover = clamp(diffuseColor.a + fresnel * 0.9, 0.0, 1.0);
      vec3 tint = (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * diffuseColor.a;
      gl_FragColor = vec4(tint + mirror * 1.4, cover);`,
    )
    .replace('#include <premultiplied_alpha_fragment>', '');
}

const isRole = (value: unknown): value is MaterialRole => typeof value === 'string';

/** Without baked light a surface would read as sealed and unlit, which is black. Open and unlit is the safe guess. */
function ensureBake(geometry: BufferGeometry): void {
  if (geometry.hasAttribute('_bake')) return;
  const { count } = geometry.getAttribute('position');
  const bake = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) bake.set([1, 0, 2], i * 3);
  geometry.setAttribute('_bake', new BufferAttribute(bake, 3));
}

/** Adds to the shader of every material in a model. */
export interface Extension {
  /** Identifies the compiled programs, so models with and without it don't share them. */
  key: string | ((role: MaterialRole) => string);
  /** Runs once on the model before its materials are prepared. */
  setup?: (root: Object3D) => void;
  apply: (shader: Shader, role: MaterialRole) => void;
  /** Seen from close by, so its pictures may be twice as sharp. */
  close?: boolean;
}

/** Binds a GLB to the daylight rig and sets shadow flags by what each material is. */
export function prepareModel(root: Object3D, extension?: Extension): void {
  extension?.setup?.(root);
  const unknown = new Set<string>();
  root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
    const material = object.material;
    const role = isRole(material.userData.role) ? material.userData.role : roleOf(material.name);
    if (role === 'unknown') unknown.add(material.name || object.name);
    object.castShadow = role !== 'glass' && role !== 'ground' && role !== 'grass';
    object.receiveShadow = role !== 'glass';
    // Woodland stands outside the shadow area, and these are too fine to notice in the water.
    if (object.name.startsWith('TreeFar')) object.castShadow = false;
    if (role === 'grass' || object.name === 'TreeFar_Bark') object.layers.set(UNREFLECTED_LAYER);
    ensureBake(object.geometry);

    if (material.userData.prepared) return;
    material.userData.prepared = true;

    const leafy = role === 'leaf' || role === 'grass';
    if (role === 'glass') {
      material.side = DoubleSide;
      material.transparent = true;
      material.depthWrite = false;
      material.premultipliedAlpha = true;
      material.vertexColors = false;
      material.onBeforeCompile = (shader) => {
        addGlass(shader);
        extension?.apply(shader, role);
      };
    } else {
      material.onBeforeCompile = (shader) => {
        addBakedLight(shader);
        if (leafy) addFoliage(shader);
        extension?.apply(shader, role);
      };
    }
    for (const map of new Set(Object.values(material))) {
      if (!(map instanceof Texture)) continue;
      map.anisotropy = DEVICE.budget.anisotropy;
      // Cut-out leaves need their edges, and light masks the gaps between their patches.
      if (!material.alphaTest && map !== material.aoMap) fitTexture(map, DEVICE.budget.texture * (extension?.close ? 2 : 1));
      shareTexture(map);
    }
    const key = (role === 'glass' ? 'oriel-glass' : leafy ? 'oriel-foliage' : 'oriel-baked') + (typeof extension?.key === 'function' ? extension.key(role) : (extension?.key ?? ''));
    material.customProgramCacheKey = () => key;
    material.needsUpdate = true;
  });
  if (unknown.size) console.warn(`Materials without a known prefix, shown as plain solids: ${[...unknown].join(', ')}`);
}
