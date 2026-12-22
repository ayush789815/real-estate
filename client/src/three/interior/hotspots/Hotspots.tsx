import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import type { Stay } from '@/data/apartments/inside';
import { filesInView, fileOf, roomsIn, type RoomFileId } from '@/data/apartments/roomFiles';
import { BUILDING, floorY } from '@/data/building';
import { closeDetail, useDetails } from '@/store/details';
import { useInterior } from '@/store/interior';
import { useTour } from '@/store/tour';
import type { RoomParts } from '../rooms/readRoom';
import { Hotspot } from './Hotspot';
import { readSpots, readWalls } from './readSpots';
import { NEAR, type Spot, type SpotField } from './SpotField';

/** Two markers closer than this on screen would read as one. The nearer thing keeps its marker. */
const APART = 34;

/** The ray through a point of the view. `x` and `y` run from 0 to 1. */
const direction = new Vector3();
export function pickAt(field: SpotField, camera: PerspectiveCamera, height: number, x: number, y: number): Spot | null {
  direction.set(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position).normalize();
  return field.pick(camera.position, direction, MathUtils.degToRad(camera.fov) / height);
}

interface Props {
  /** The room files that are loaded, by name. A new map whenever one comes or goes. */
  parts: ReadonlyMap<RoomFileId, RoomParts>;
  stay: Stay;
  field: SpotField;
}

/** Fills the field with what the loaded rooms hold, and shows a marker on whatever can be opened from here. */
export function Hotspots({ parts, stay, field }: Props) {
  const { gl, size } = useThree();
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const markers = useRef(new Map<string, HTMLElement>());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const farthest = useRef(0);
  const [spots, setSpots] = useState<readonly Spot[]>([]);
  const { plan, home, room } = stay;

  useEffect(() => {
    const all = (purpose: 'item' | 'hotspot' | 'door') => new Map([...parts.values()].flatMap((p) => [...p[purpose]]));
    const found = { item: all('item'), hotspot: all('hotspot'), door: all('door') };
    const loaded = new Set([...parts.keys()].flatMap((file) => [...roomsIn(file)]));
    const floor = floorY(home.floor);
    field.fill(readSpots(plan, floor, loaded, found), readWalls(plan, floor, BUILDING.floorHeight - BUILDING.slab, found));
    setSpots(field.spots);
  }, [parts, plan, home, field]);

  useEffect(() => {
    const canvas = gl.domElement;
    const move = (event: PointerEvent) => {
      const area = canvas.getBoundingClientRect();
      pointer.current = event.pointerType === 'mouse' && event.buttons === 0 ? { x: (event.clientX - area.left) / area.width, y: (event.clientY - area.top) / area.height } : null;
    };
    const leave = () => {
      pointer.current = null;
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      useDetails.setState({ open: null, pointed: null });
    };
  }, [gl]);

  // Someone moved on to the next thing: measure anew how far from it they may go.
  useEffect(() => useDetails.subscribe((s, before) => void (s.open !== before.open && (farthest.current = 0))), []);

  const onScreen = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const { covered, held } = useInterior.getState();
    const { playing, stepping, to } = useTour.getState();
    const { open, pointed } = useDetails.getState();
    // On the way between two stops there is nothing to stop for.
    const busy = covered || (stay.tour && (stepping || (playing && to !== null)));
    if (busy) field.rest();
    const seen = busy ? [] : field.look(camera.position);

    const kept: [number, number][] = [];
    const shown = new Set<string>();
    for (const { marker, detail } of seen) {
      onScreen.copy(marker).project(camera);
      if (onScreen.z > 1) continue;
      const [x, y] = [((onScreen.x + 1) / 2) * size.width, ((1 - onScreen.y) / 2) * size.height];
      if (detail.id !== open && kept.some(([kx, ky]) => Math.hypot(kx - x, ky - y) < APART)) continue;
      kept.push([x, y]);
      shown.add(detail.id);
    }
    for (const [id, element] of markers.current) element.toggleAttribute('data-shown', shown.has(id));

    const at = held ? { x: 0.5, y: 0.5 } : pointer.current;
    const under = (at && !busy && pickAt(field, camera, size.height, at.x, at.y)?.detail.id) || null;
    if (under !== pointed) useDetails.setState({ pointed: under });
    const { style } = gl.domElement;
    if (style.cursor !== 'grabbing') style.cursor = under ? 'pointer' : 'grab';

    // The panel belongs to what is in view, so it closes once someone has moved on.
    const spot = field.get(open);
    if (!open) return;
    const away = spot ? Math.hypot(spot.marker.x - camera.position.x, spot.marker.z - camera.position.z) : 0;
    if (!farthest.current) farthest.current = Math.max(away, NEAR) + 1;
    if (busy || away > farthest.current) closeDetail();
  });

  const near = useMemo(() => new Set([...filesInView(plan, room), fileOf(room)]), [plan, room]);
  return spots.filter((s) => near.has(fileOf(s.detail.room))).map((spot) => <Hotspot key={spot.detail.id} spot={spot} markers={markers} />);
}
