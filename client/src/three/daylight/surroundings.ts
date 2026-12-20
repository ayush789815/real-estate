import {
  Color,
  CubeCamera,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoBlending,
  WebGLCubeRenderTarget,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/** Just in front of the façade, at mid height: the view most of the glass has. */
const VIEWPOINT = [0, 20, 11] as const;
const SIZE = 256;

/**
 * Photographs the land around the building, once, so glass and bronze can
 * reflect hills and trees instead of an empty horizon.
 *
 * Only surface colour is stored, with haze in the alpha channel. The sky shader
 * lights it for each hour, so one capture serves the whole day.
 */
export function captureSurroundings(gl: WebGLRenderer, land: Object3D): WebGLCubeRenderTarget {
  const target = new WebGLCubeRenderTarget(SIZE, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  const camera = new CubeCamera(1, 4000, target);
  camera.position.set(...VIEWPOINT);

  const original = new Map<Mesh, Material | Material[]>();
  const flat = new Map<MeshStandardMaterial, MeshBasicMaterial>();
  land.traverse((object) => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshStandardMaterial)) return;
    let material = flat.get(object.material);
    if (!material) flat.set(object.material, (material = colourOnly(object.material)));
    original.set(object, object.material);
    object.material = material;
  });

  const clear = gl.getClearColor(new Color());
  const alpha = gl.getClearAlpha();
  gl.setClearColor(0x000000, 0);
  try {
    camera.update(gl, land as Parameters<CubeCamera['update']>[1]);
  } finally {
    gl.setClearColor(clear, alpha);
    for (const [mesh, material] of original) mesh.material = material;
    for (const material of flat.values()) material.dispose();
  }
  return target;
}

function colourOnly({ map, color, vertexColors, alphaTest, side }: MeshStandardMaterial): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ map, color, vertexColors, alphaTest, side, blending: NoBlending });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      /* glsl */ `#include <opaque_fragment>
      float reach = 0.0004 / gl_FragCoord.w;
      gl_FragColor.a = exp(-reach * reach);
      gl_FragColor.rgb *= gl_FragColor.a;`,
    );
  };
  material.customProgramCacheKey = () => 'oriel-surroundings';
  return material;
}
