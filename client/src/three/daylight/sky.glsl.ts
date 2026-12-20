/** Sky colour along a direction. Shared by the dome, the environment capture and the water. */
export const SKY_GLSL = /* glsl */ `
  uniform vec3 uSunDirection;
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uCloud;

  float skyHash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1, 0)), f.x),
               mix(skyHash(i + vec2(0, 1)), skyHash(i + vec2(1, 1)), f.x), f.y);
  }
  float skyFbm(vec2 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += amp * skyNoise(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p;
      amp *= 0.5;
    }
    return sum;
  }

  vec3 skyBase(vec3 dir) {
    float h = max(dir.y, 0.0);
    float sun = max(dot(dir, uSunDirection), 0.0);
    vec3 color = mix(uHorizon, uZenith, pow(smoothstep(0.0, 0.75, h), 0.62));
    vec2 flat2 = normalize(dir.xz + 1e-5);
    float toward = max(dot(flat2, normalize(uSunDirection.xz)), 0.0);
    color += uGlow * exp(-h * 7.0) * pow(toward, 3.0) * 0.42;
    color += uGlow * (pow(sun, 10.0) * 0.16 + pow(sun, 90.0) * 0.5);
    return color;
  }

  vec3 skyWithClouds(vec3 dir, float time) {
    vec3 color = skyBase(dir);
    float h = max(dir.y, 0.0);
    vec2 p = dir.xz / (h + 0.16);
    // High cirrus: one broad mass, pulled into streaks along the wind.
    vec2 q = mat2(0.86, -0.5, 0.5, 0.86) * p;
    float mass = skyFbm(q * vec2(0.55, 1.15) + vec2(time * 0.0025, 3.7));
    float streak = skyFbm(q * vec2(1.5, 2.6) + mass * 1.6 + vec2(time * 0.004, 0.0));
    float cover = smoothstep(0.54, 0.92, mass * 0.72 + streak * 0.5) * smoothstep(0.015, 0.16, h);
    float sun = max(dot(dir, uSunDirection), 0.0);
    vec3 lit = uCloud * (0.82 + 0.5 * pow(sun, 6.0));
    return mix(color, lit, cover * 0.62);
  }
`;
