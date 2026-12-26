import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DepthFormat, DepthTexture, FogExp2, LessEqualCompare, LinearFilter, RedFormat, UnsignedIntType, Vector3, WebGLRenderTarget, type DirectionalLight } from 'three';
import { sunElevation } from '@/data/sunPath';
import { useExperience } from '@/store/experience';
import { frameClock, isShadowFrame, shadowRequest } from '@/three/core/frameClock';
import { UNREFLECTED_LAYER, UNSEEN_LAYER } from '@/three/core/layers';
import { DEVICE, QUALITY } from '@/three/core/quality';
import { EnvironmentLibrary } from './EnvironmentLibrary';
import { createDaylightState, sampleDaylight, type DaylightState } from './palette';
import { Sky } from './Sky';
import { sunDirection } from './sun';
import { daylightUniforms as u } from './uniforms';

interface Props {
  /** Solar hour to light the scene for. Read every frame, so it can be driven by scroll. */
  hour: () => number;
  /** Earliest and latest hour that will be asked for. */
  range: readonly [number, number];
  /** Centre and radius of the area that needs sharp shadows, in metres. */
  focus?: [number, number, number];
  radius?: number;
  /** Multiplies the camera's exposure: eyes adjust to the dimmer light indoors. */
  exposure?: number;
  /** Name of the object around the building, to be seen in its reflections. */
  surroundings?: string;
  /** Holds water, leaves and clouds still. */
  still?: boolean;
}

/**
 * Where the sun's shadows are drawn, as three.js would make it, but with the
 * smallest colour picture there is. Only the depth is ever looked at, and the
 * usual one takes as much memory again.
 */
function shadowPicture(size: number): WebGLRenderTarget {
  const depthTexture = new DepthTexture(size, size, UnsignedIntType);
  depthTexture.format = DepthFormat;
  depthTexture.compareFunction = LessEqualCompare;
  depthTexture.minFilter = depthTexture.magFilter = LinearFilter;
  return new WebGLRenderTarget(size, size, { format: RedFormat, depthTexture });
}

/** Environments prepared per frame while the loading screen is still up. */
const FILL_PER_FRAME = 4;

const tint = (target: Color, source: Color, gain: number) => target.copy(source).multiplyScalar(gain);

/** The sun's strength, fading as it meets the hills rather than switching off. */
const sunStrength = (hour: number, state: DaylightState) =>
  state.sunPower * Math.min(1, Math.max(0, (sunElevation(hour) + 0.01) / 0.07));

/** Writes everything the sky shader needs for an hour. */
function lightSky(hour: number, state: DaylightState, direction: Vector3): void {
  sampleDaylight(hour, state);
  sunDirection(hour, direction);
  u.uSunDirection.value.copy(direction);
  tint(u.uZenith.value, state.zenith, state.skyPower);
  tint(u.uHorizon.value, state.horizon, state.skyPower);
  tint(u.uCloud.value, state.cloud, state.skyPower);
  tint(u.uGlow.value, state.glow, state.glowPower);
  tint(u.uGround.value, state.ground, state.skyPower);
  tint(u.uSunColor.value, state.sun, sunStrength(hour, state));
}

/**
 * Sun, sky, haze, reflections and evening lamps from a single value: the hour.
 * Reflections come from the same sky the visitor sees, prepared in advance.
 */
export function Daylight({ hour, range, focus = [0, 18, 0], radius = 62, exposure = 1, surroundings, still = false }: Props) {
  const { gl, scene } = useThree();
  const shadowMap = useExperience((s) => QUALITY[s.quality].shadowMap);
  const setLightReady = useExperience((s) => s.setLightReady);
  const light = useRef<DirectionalLight>(null);
  const library = useRef<EnvironmentLibrary | null>(null);
  const state = useMemo(createDaylightState, []);
  const direction = useMemo(() => new Vector3(), []);
  const shadowAt = useRef(Number.NaN);
  const [start, end] = range;

  useEffect(() => {
    scene.fog = new FogExp2(0xffffff, 0.0005);
    gl.shadowMap.autoUpdate = false;
    const around = surroundings ? scene.getObjectByName(surroundings) : undefined;
    const day = new EnvironmentLibrary(gl, [start, end], DEVICE.budget.sky, (h) => lightSky(h, state, direction), around);
    library.current = day;
    return () => {
      scene.fog = null;
      scene.environment = null;
      gl.shadowMap.autoUpdate = true;
      library.current = null;
      day.dispose();
      setLightReady(false);
    };
  }, [gl, scene, start, end, state, direction, surroundings, setLightReady]);

  // Looking somewhere else needs the shadows drawn there.
  const [x, y, z] = focus;
  useEffect(() => {
    shadowRequest.wanted = true;
  }, [x, y, z, radius]);

  // A new shadow map size needs a new texture.
  useEffect(() => {
    const shadow = light.current?.shadow;
    shadow?.map?.dispose();
    if (shadow) {
      shadow.map = shadowPicture(shadowMap);
      // A wall nobody sees still keeps the sun out.
      shadow.camera.layers.enable(UNREFLECTED_LAYER);
      shadow.camera.layers.enable(UNSEEN_LAYER);
    }
    shadowAt.current = Number.NaN;
  }, [shadowMap]);

  useFrame((_, delta) => {
    const now = hour();
    const sun = light.current;
    const day = library.current;
    if (!sun || !day) return;
    frameClock.count += 1;

    if (!day.complete) {
      day.fill(FILL_PER_FRAME);
      if (day.complete) setLightReady(true);
    }
    scene.environment = day.at(now);

    lightSky(now, state, direction);
    if (!still) u.uTime.value += Math.min(delta, 0.1);
    u.uLamps.value = state.lamps;

    sun.color.copy(state.sun);
    sun.intensity = sunStrength(now, state);

    const fog = scene.fog as FogExp2 | null;
    if (fog) {
      fog.color.copy(u.uHorizon.value);
      fog.density = u.uFogDensity.value = 0.00042 * state.haze;
    }
    gl.toneMappingExposure = state.exposure * exposure;

    // Shadows and the water's mirror take alternate frames, so no single frame
    // pays for both. The sun and its shadow map move together: a light that has
    // moved on from its map would slide every shadow.
    const moved = shadowRequest.wanted || !(Math.abs(now - shadowAt.current) < 0.004);
    const first = Number.isNaN(shadowAt.current);
    if (moved && (first || isShadowFrame())) {
      shadowAt.current = now;
      shadowRequest.wanted = false;
      sun.target.position.set(...focus);
      sun.target.updateMatrixWorld();
      sun.position.copy(sun.target.position).addScaledVector(direction, 160);
      if (direction.y < 0.02) sun.position.y = sun.target.position.y + 3;
      // A new map has to be drawn once even at night: until then the graphics card refuses
      // everything that would look into it, and the building is gone.
      gl.shadowMap.needsUpdate = first || sun.intensity > 0;
    }
  }, -2);

  return (
    <>
      <Sky />
      <ambientLight intensity={0.06} />
      <directionalLight
        ref={light}
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        // In proportion to the shadow map's texels. Set for a building, they would let
        // sunlight slip in along every ceiling of a room.
        shadow-bias={-0.0004 * Math.min(1, (radius / 62) ** 2)}
        shadow-normalBias={0.05 * Math.min(1, radius / 62)}
        shadow-radius={2.4}
      >
        <orthographicCamera attach="shadow-camera" args={[-radius, radius, radius, -radius, 1, 360]} />
      </directionalLight>
    </>
  );
}
