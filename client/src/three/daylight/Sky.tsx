import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, ShaderMaterial, type Mesh } from 'three';
import { SKY_GLSL } from './sky.glsl';
import { daylightUniforms } from './uniforms';

/** `capture` is the version seen by the environment map: it adds the ground and leaves out the sun disc. */
export function createSkyMaterial(capture: boolean): ShaderMaterial {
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
      varying vec3 vDir;
      ${SKY_GLSL}
      void main() {
        vec3 dir = normalize(vDir);
        vec3 color = skyWithClouds(dir, uTime);
        ${
          capture
            ? 'float ridge = 0.05 + 0.1 * skyNoise(vec2(atan(dir.z, dir.x) * 4.0, 2.0)); color = mix(color, uGround * 0.34, smoothstep(ridge + 0.015, ridge - 0.015, dir.y)); color = mix(color, uGround * (0.35 + 0.65 * smoothstep(-0.6, -0.02, dir.y)), smoothstep(0.015, -0.03, dir.y));'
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

export function Sky() {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(() => createSkyMaterial(false), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera }) => mesh.current?.position.copy(camera.position));
  return (
    <mesh ref={mesh} material={material} frustumCulled={false} renderOrder={SKY_ORDER}>
      <sphereGeometry args={[4500, 48, 24]} />
    </mesh>
  );
}
