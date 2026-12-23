import { Mesh, Scene, SphereGeometry, type ShaderMaterial, type Object3D, type Texture, type WebGLCubeRenderTarget, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { SmallPMREMGenerator } from '@/three/core/smallPmrem';
import { createSkyMaterial } from './Sky';
import { captureSurroundings } from './surroundings';

/**
 * Hours between prepared environments. The sky turns quickly around sunrise and
 * sunset and barely moves at midday, so the samples follow it.
 */
function sampleHours(start: number, end: number): number[] {
  const hours: number[] = [];
  for (let h = start; h < end; h += h < 8 ? 0.2 : h < 16 ? 0.4 : h < 17 ? 0.2 : 0.1) hours.push(h);
  hours.push(end);
  return hours;
}

/**
 * Reflections for the whole day, filtered once up front.
 *
 * Filtering one environment map takes around 7.5 ms of GPU time whatever its
 * size, because the cost is in its many small render passes. Doing that while
 * scrolling was the main cause of dropped frames.
 */
export class EnvironmentLibrary {
  private readonly hours: number[];
  private readonly targets: (WebGLRenderTarget | undefined)[];
  private readonly generator: SmallPMREMGenerator;
  private readonly world = new Scene();
  private readonly geometry = new SphereGeometry(50, 32, 16);
  private readonly material: ShaderMaterial;
  private readonly land: WebGLCubeRenderTarget | null;
  private readonly light: (hour: number) => void;
  private filled = 0;

  /**
   * `light` must set the sky's colours for an hour; it is called before each
   * capture. `surroundings` is whatever stands around the building.
   */
  constructor(gl: WebGLRenderer, range: readonly [number, number], size: number, light: (hour: number) => void, surroundings?: Object3D) {
    this.hours = sampleHours(...range);
    this.targets = new Array(this.hours.length);
    this.generator = new SmallPMREMGenerator(gl, size);
    this.light = light;
    this.land = surroundings ? captureSurroundings(gl, surroundings) : null;
    this.material = createSkyMaterial(true, this.land?.texture);
    this.world.add(new Mesh(this.geometry, this.material));
  }

  get complete(): boolean {
    return this.filled === this.hours.length;
  }

  /** Prepares up to `count` more environments. */
  fill(count: number): void {
    for (let i = 0; i < this.hours.length && count > 0; i++) {
      if (this.targets[i]) continue;
      this.prepare(i);
      count -= 1;
    }
  }

  /** The environment closest to an hour, prepared on the spot if it isn't there yet. */
  at(hour: number): Texture {
    let nearest = 0;
    for (let i = 1; i < this.hours.length; i++) {
      if (Math.abs(this.hours[i] - hour) < Math.abs(this.hours[nearest] - hour)) nearest = i;
    }
    return (this.targets[nearest] ?? this.prepare(nearest)).texture;
  }

  dispose(): void {
    for (const target of this.targets) target?.dispose();
    this.generator.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this.land?.dispose();
  }

  private prepare(index: number): WebGLRenderTarget {
    this.light(this.hours[index]);
    const target = this.generator.fromScene(this.world, 0, 0.1, 100);
    this.targets[index] = target;
    this.filled += 1;
    // Nothing more to photograph, so the tools for it can go.
    if (this.complete) {
      this.generator.rest();
      this.land?.dispose();
    }
    return target;
  }
}
