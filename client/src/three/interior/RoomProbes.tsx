import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { CubeCamera, HalfFloatType, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, Scene, WebGLCubeRenderTarget, type WebGLRenderer } from 'three';
import type { ApartmentPlan } from '@/data/apartments/plan';
import { fileOf, filesInView, roomsIn, type RoomFileId } from '@/data/apartments/roomFiles';
import { BUILDING } from '@/data/building';
import { insideHour } from '@/store/interior';
import { offscreen } from '@/three/core/frameClock';
import { UNREFLECTED_LAYER, UNSEEN_LAYER } from '@/three/core/layers';
import { DEVICE } from '@/three/core/quality';
import { SmallPMREMGenerator } from '@/three/core/smallPmrem';
import type { LoadedRoom } from './rooms/loadRoom';

const SIZE = DEVICE.budget.probe;
/** Above tables and backs of chairs, below lamps. */
const HEIGHT = 1.5;
/** Six pictures of the scene in one frame is noticeable; two in a row would be a stumble. */
const FRAMES_BETWEEN = 12;

/** Takes the pictures that rooms reflect. One set of buffers serves every room. */
class ProbeCamera {
  private readonly picture = new WebGLCubeRenderTarget(SIZE, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter });
  private readonly camera = new CubeCamera(0.05, 6000, this.picture);
  private readonly filter: SmallPMREMGenerator;
  private readonly gl: WebGLRenderer;

  constructor(gl: WebGLRenderer) {
    this.gl = gl;
    this.filter = new SmallPMREMGenerator(gl, SIZE);
    this.camera.layers.enable(UNREFLECTED_LAYER);
    this.camera.layers.enable(UNSEEN_LAYER);
  }

  capture(scene: Scene, { scene: room, probe }: LoadedRoom, plan: ApartmentPlan, file: RoomFileId, floor: number): void {
    if (!probe) return;
    const areas = plan.rooms.filter((r) => roomsIn(file).includes(r.id)).flatMap((r) => r.area);
    const [x0, z0, x1, z1] = [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...areas.map((a) => a[k])));
    // Stands in the largest part of the room: the middle of an L can be inside a wall.
    const size = (a: readonly number[]) => (a[2] - a[0]) * (a[3] - a[1]);
    const main = areas.reduce((a, b) => (size(b) > size(a) ? b : a));
    probe.uProbeAt.value.set((main[0] + main[2]) / 2, floor + HEIGHT, (main[1] + main[3]) / 2);
    probe.uProbeMin.value.set(x0, floor, z0);
    probe.uProbeMax.value.set(x1, floor + BUILDING.floorHeight - BUILDING.slab, z1);
    this.camera.position.copy(probe.uProbeAt.value);

    // The finishing pass leaves clearing to itself.
    const { autoClear } = this.gl;
    this.gl.autoClear = true;
    offscreen.busy = true;
    try {
      this.camera.update(this.gl, scene);
      probe.target = this.filter.fromCubemap(this.picture.texture, probe.target) as WebGLCubeRenderTarget;
    } finally {
      offscreen.busy = false;
      this.gl.autoClear = autoClear;
    }
    const { texture } = probe.target;
    probe.uProbe.value = 1;
    room.traverse((object) => {
      if (object instanceof Mesh && object.material instanceof MeshStandardMaterial) object.material.envMap = texture;
    });
  }

  /** Gives back the memory between captures. It is taken again when needed. */
  rest(): void {
    this.picture.dispose();
    this.filter.rest();
  }

  dispose(): void {
    this.picture.dispose();
    this.filter.dispose();
  }
}

interface Props {
  rooms: ReadonlyMap<RoomFileId, LoadedRoom>;
  plan: ApartmentPlan;
  /** Height of the floor these rooms stand on. */
  floor: number;
  /** The room the visitor is in. Its reflections come first. */
  room: string;
}

/** Keeps each room's reflections true: taken when it arrives, when a room in view of it does, and when the hour changes. */
export function RoomProbes({ rooms, plan, floor, room }: Props) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useRef<ProbeCamera | null>(null);
  /** The hour each file's reflections were taken at. Missing when they have to be taken again. */
  const taken = useRef(new Map<RoomFileId, number>());
  const before = useRef(new Set<RoomFileId>());
  const wait = useRef(0);
  /** Pictures have been taken since the camera last rested. */
  const busy = useRef(false);
  const last = useRef(Number.NaN);

  useEffect(() => {
    const made = new ProbeCamera(gl);
    camera.current = made;
    taken.current.clear();
    return () => {
      camera.current = null;
      made.dispose();
    };
  }, [gl, floor]);

  useEffect(() => {
    const changed = [...rooms.keys()].filter((f) => !before.current.has(f));
    for (const file of [...taken.current.keys()]) {
      if (!rooms.has(file) || roomsIn(file).some((r) => filesInView(plan, r).some((f) => changed.includes(f)))) taken.current.delete(file);
    }
    before.current = new Set(rooms.keys());
  }, [rooms, plan]);

  useFrame(() => {
    const hour = insideHour();
    const settled = hour === last.current;
    last.current = hour;
    wait.current -= 1;
    // While the light is changing every picture would be out of date at once.
    if (!settled || wait.current > 0 || !camera.current) return;
    const here = fileOf(room);
    // Doors and openings belong to no room, and reflect the sky.
    const old = [...rooms].filter(([file, r]) => r.probe && roomsIn(file).length > 0 && taken.current.get(file) !== hour).map(([file]) => file);
    const next = old.includes(here) ? here : (old.find((f) => filesInView(plan, room).includes(f)) ?? old[0]);
    if (!next) {
      if (busy.current) camera.current.rest();
      busy.current = false;
      return;
    }
    busy.current = true;
    camera.current.capture(scene, rooms.get(next)!, plan, next, floor);
    taken.current.set(next, hour);
    wait.current = FRAMES_BETWEEN;
  }, -1);

  return null;
}
