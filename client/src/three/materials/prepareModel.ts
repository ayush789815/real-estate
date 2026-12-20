import {
  DoubleSide,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { daylightUniforms as u } from '@/three/daylight/uniforms';

type Shader = WebGLProgramParametersWithUniforms;

/**
 * The asset pipeline stores three values per vertex in `_bake`:
 *   x  sky visibility, 0 (sealed) to 1 (open)
 *   y  light received from nearby lamps
 *   z  the point in the evening when those lamps switch on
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
      totalEmissiveRadiance += diffuseColor.rgb * uLampColor * vBake.y * smoothstep(vBake.z, vBake.z + 0.05, uLamps) * 0.8;`,
    )
    .replace(
      '#include <aomap_fragment>',
      /* glsl */ `#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vBake.x;
      reflectedLight.indirectSpecular *= mix(0.12, 1.0, smoothstep(0.05, 0.75, vBake.x));`,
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

/** Binds a pipeline GLB to the daylight rig and sets shadow flags by material. */
export function prepareModel(root: Object3D): void {
  const seen = new Set<string>();
  root.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
    const material = object.material;
    const name = material.name;
    object.castShadow = name !== 'Glass' && name !== 'Terrain' && name !== 'Grass';
    object.receiveShadow = name !== 'Glass';
    // Woodland stands outside the shadow area, and these are too fine to notice in the water.
    if (object.name.startsWith('TreeFar')) object.castShadow = false;
    if (name === 'Grass' || object.name === 'TreeFar_Bark') object.layers.set(UNREFLECTED_LAYER);

    if (seen.has(material.uuid) || material.userData.prepared) return;
    seen.add(material.uuid);
    material.userData.prepared = true;

    const leafy = name === 'Foliage' || name === 'Grass';
    if (name === 'Glass') {
      material.side = DoubleSide;
      material.depthWrite = false;
      material.premultipliedAlpha = true;
      material.vertexColors = false;
      material.onBeforeCompile = addGlass;
    } else {
      material.onBeforeCompile = (shader) => {
        addBakedLight(shader);
        if (leafy) addFoliage(shader);
      };
    }
    for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = 8;
    material.customProgramCacheKey = () => (name === 'Glass' ? 'oriel-glass' : leafy ? 'oriel-foliage' : 'oriel-baked');
    material.needsUpdate = true;
  });
}
