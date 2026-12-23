import { useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, PlaneGeometry, RepeatWrapping, ShaderMaterial, TextureLoader, Mesh } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { SITE } from '@/data/site';
import { useExperience } from '@/store/experience';
import { frameClock, isShadowFrame, offscreen } from '@/three/core/frameClock';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { QUALITY } from '@/three/core/quality';
import { SKY_GLSL } from '@/three/daylight/sky.glsl';
import { daylightUniforms } from '@/three/daylight/uniforms';

const vertexShader = /* glsl */ `
  uniform mat4 textureMatrix;
  varying vec4 vProjected;
  varying vec3 vWorld;
  void main() {
    vProjected = textureMatrix * vec4(position, 1.0);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = (reflective: boolean) => /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform sampler2D tNormal;
  uniform vec3 color;
  uniform vec3 uSunColor;
  uniform float uTime;
  uniform float uFogDensity;
  varying vec4 vProjected;
  varying vec3 vWorld;
  ${SKY_GLSL}

  vec2 ripple(vec2 p) {
    vec2 a = texture2D(tNormal, p / 11.0 + vec2(uTime * 0.012, uTime * 0.007)).xy;
    vec2 b = texture2D(tNormal, p.yx / 27.0 - vec2(uTime * 0.006, -uTime * 0.009)).xy;
    vec2 c = texture2D(tNormal, p / 143.0 + vec2(-uTime * 0.002, uTime * 0.0015)).xy;
    return (a + b * 1.2 + c * 1.1) * 2.0 - 3.3;
  }

  void main() {
    vec3 toCamera = cameraPosition - vWorld;
    float distance = length(toCamera);
    vec3 view = toCamera / distance;
    vec2 slope = ripple(vWorld.xz);
    // Wind lanes: bands of calm between bands of ripple.
    float lane = smoothstep(0.3, 0.75, skyFbm(vWorld.xz * vec2(0.006, 0.021) + uTime * 0.004));
    slope *= mix(0.35, 1.0, lane);
    vec3 normal = normalize(vec3(slope.x * 0.075, 1.0, slope.y * 0.075));

    float facing = max(dot(view, normal), 0.0);
    float fresnel = 0.025 + 0.975 * pow(1.0 - facing, 5.0);

    vec3 bounced = reflect(-view, normal);
    bounced.y = abs(bounced.y);
    vec3 mirrored;
    ${
      reflective
        ? `
    vec2 uv = vProjected.xy / vProjected.w;
    vec2 offset = vec2(slope.x * 0.012, slope.y * 0.035) * clamp(60.0 / distance, 0.12, 1.4);
    // Ripples stretch reflections towards the viewer; a few taps along that axis stand in for it.
    float smear = 0.02 * clamp(60.0 / distance, 0.1, 1.0);
    mirrored = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      mirrored += texture2D(tDiffuse, clamp(uv + offset + vec2(0.0, (float(i) - 2.0) * smear * 0.5), 0.001, 0.999)).rgb;
    }
    mirrored /= 5.0;`
        : 'mirrored = skyBase(bounced);'
    }

    vec3 skyLight = mix(uHorizon, uZenith, 0.5);
    vec3 deep = color * (skyLight * 0.9 + uSunColor * 0.05);
    vec3 result = mix(deep, mirrored, clamp(fresnel * 1.15, 0.0, 1.0));
    result += uSunColor * pow(max(dot(bounced, uSunDirection), 0.0), 900.0) * 3.0;

    float fog = 1.0 - exp(-uFogDensity * uFogDensity * distance * distance);
    result = mix(result, uHorizon, fog);
    gl_FragColor = vec4(result, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const createUniforms = () => ({
  tDiffuse: { value: null },
  tNormal: { value: null },
  textureMatrix: { value: null },
  color: { value: null },
  ...daylightUniforms,
});

/**
 * Draws the mirror image every other frame, opposite the shadows. The image and
 * its projection are stored together, so the frame in between still lines up;
 * ripples are computed separately and stay at full rate.
 */
function halveMirrorRate(mirror: Reflector): void {
  const draw = mirror.onBeforeRender;
  let drawn = -Infinity;
  mirror.onBeforeRender = function (...args) {
    // After a while out of view the picture is an old one.
    const old = frameClock.count - drawn > 2;
    if (offscreen.busy || (!old && isShadowFrame())) return;
    drawn = frameClock.count;
    mirror.getReflectionCamera(args[2]).layers.disable(UNREFLECTED_LAYER);
    draw.apply(this, args);
  };
}

/** The harbour: a true mirrored render of the scene where the device can afford it, sky only where it can't. */
export function Water() {
  const quality = useExperience((s) => s.quality);
  const { reflection } = QUALITY[quality];
  const normals = useLoader(TextureLoader, '/textures/water-normal.webp');
  const camera = useThree((s) => s.camera);
  const aspect = useThree((s) => Math.round((s.size.width / s.size.height) * 4) / 4);

  const mesh = useMemo(() => {
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.anisotropy = 8;
    const geometry = new PlaneGeometry(9000, 9000);
    const tint = '#1d4a52';
    let water: Mesh;
    if (reflection > 0) {
      water = new Reflector(geometry, {
        color: tint,
        textureWidth: Math.round(reflection * aspect),
        textureHeight: reflection,
        clipBias: 0.003,
        multisample: 2,
        shader: {
          name: 'WaterMirror',
          uniforms: createUniforms(),
          vertexShader,
          fragmentShader: fragmentShader(true),
        },
      });
    } else {
      water = new Mesh(
        geometry,
        new ShaderMaterial({
          name: 'WaterSky',
          uniforms: createUniforms(),
          vertexShader: vertexShader.replace('textureMatrix * ', ''),
          fragmentShader: fragmentShader(false),
        }),
      );
      (water.material as ShaderMaterial).uniforms.color.value = new Color(tint);
    }
    const material = water.material as ShaderMaterial;
    // Reflector clones its uniforms, so point them back at the shared ones.
    Object.assign(material.uniforms, daylightUniforms);
    material.uniforms.tNormal.value = normals;
    if (water instanceof Reflector) halveMirrorRate(water);
    // After the building and before the sky: hidden water is never shaded.
    water.userData.outdoors = true;
    water.renderOrder = 10;
    water.rotation.x = -Math.PI / 2;
    water.position.y = SITE.waterLevel;
    return water;
  }, [normals, reflection, aspect]);

  useEffect(() => {
    camera.layers.enable(UNREFLECTED_LAYER);
  }, [camera]);

  useEffect(
    () => () => {
      mesh.geometry.dispose();
      if (mesh instanceof Reflector) mesh.dispose();
      else (mesh.material as ShaderMaterial).dispose();
    },
    [mesh],
  );

  return <primitive object={mesh} />;
}
