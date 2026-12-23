import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, ShaderMaterial, type CubeTexture, type Mesh } from 'three';
import { SKY_GLSL } from './sky.glsl';
import { daylightUniforms } from './uniforms';

/** A soft, invented horizon for scenes with nothing around them. */
const PLAIN_GROUND = /* glsl */ `
  float ridge = 0.05 + 0.1 * skyNoise(vec2(atan(dir.z, dir.x) * 4.0, 2.0));
  color = mix(color, uGround * 0.34, smoothstep(ridge + 0.015, ridge - 0.015, dir.y));
  color = mix(color, groundFill, smoothstep(0.015, -0.03, dir.y));`;

/** The real surroundings, lit for the hour, standing on water that mirrors the sky. */
const CAPTURED_GROUND = /* glsl */ `
  vec3 skyLight = mix(uHorizon, uZenith, 0.5) * 0.9;
  vec3 mirrored = skyBase(normalize(vec3(dir.x, abs(dir.y), dir.z)));
  float fresnel = 0.025 + 0.975 * pow(1.0 - abs(dir.y), 5.0);
  vec3 sea = mix(vec3(0.012, 0.068, 0.084) * skyLight, mirrored, fresnel);
  color = mix(color, sea, smoothstep(0.004, -0.004, dir.y));
  vec4 land = textureCube(uLand, dir);
  // Already multiplied by its alpha, which is both coverage and haze.
  color = color * (1.0 - land.a) + land.rgb * (skyLight + uSunColor * 0.32 * max(uSunDirection.y, 0.0));
  // Windows mostly show what is level with them. Further down, plain bounced light
  // keeps water from turning the undersides of bronze green.
  color = mix(color, groundFill, smoothstep(-0.04, -0.2, dir.y));`;

/**
 * `capture` is the version seen by the environment map: it adds the ground and
 * leaves out the sun disc. `land` is what stands around the building, if known.
 */
export function createSkyMaterial(capture: boolean, land?: CubeTexture): ShaderMaterial {
  return new ShaderMaterial({
    name: capture ? 'SkyCapture' : 'Sky',
    side: BackSide,
    depthWrite: false,
    depthTest: !capture,
    uniforms: {
      uTime: daylightUniforms.uTime,
      uSunDirection: daylightUniforms.uSunDirection,
      uZenith: daylightUniforms.uZenith,
      uHorizon: daylightUniforms.uHorizon,
      uGlow: daylightUniforms.uGlow,
      uCloud: daylightUniforms.uCloud,
      uGround: daylightUniforms.uGround,
      uSunColor: daylightUniforms.uSunColor,
      uLand: { value: land ?? null },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        ${capture ? '' : 'gl_Position.z = gl_Position.w * 0.999999;'}
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uGround;
      uniform vec3 uSunColor;
      uniform samplerCube uLand;
      varying vec3 vDir;
      ${SKY_GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = skyWithClouds(dir, uTime);
        ${
          capture
            ? `vec3 groundFill = uGround * (0.35 + 0.65 * smoothstep(-0.6, -0.02, dir.y));${land ? CAPTURED_GROUND : PLAIN_GROUND}`
            : 'color += uSunColor * smoothstep(0.99985, 0.99997, dot(dir, uSunDirection)) * 5.0;'
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/** Drawn after everything solid, so cloud shading is only paid for where sky is visible. */
const SKY_ORDER = 20;

const OUTDOORS = { outdoors: true };

export function Sky() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => createSkyMaterial(false), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }) => mesh.current?.position.copy(camera.position));
  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={SKY_ORDER} userData={OUTDOORS}>
      <sphereGeometry args={[4500, 48, 24]} />
    </mesh>
  );
}
