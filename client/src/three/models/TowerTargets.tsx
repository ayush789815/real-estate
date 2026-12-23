import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Box3, Vector3, type Object3D, type Camera } from 'three';
import { spreadOffset } from '@/data/explorerViews';
import { countAvailable, homesOn } from '@/data/homes';
import type { Place } from '@/data/places';
import { useExplorer } from '@/store/explorer';

interface Props {
  root: Object3D;
  place: Place;
  spread: boolean;
  onFloor: (floor: number) => void;
  onHome: (id: string) => void;
}

interface Volume {
  id: string;
  floor: number;
  box: Box3;
}

/** The space each home takes up, measured from the model with every storey in its own place. */
function measureHomes(root: Object3D): Volume[] {
  const volumes: Volume[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    const { floor, unit } = object.userData as { floor?: number; unit?: string };
    if (floor === undefined || unit === undefined) return;
    const box = new Box3().setFromObject(object);
    const lifted = object.parent?.position.y ?? 0;
    volumes.push({ id: unit, floor, box: box.translate(new Vector3(0, -lifted, 0)) });
  });
  return volumes;
}

/** A drag that ends on the building is a turn of the camera, not a choice. */
const DRAG_PX = 6;

/**
 * What the pointer can hit. Plain boxes stand in for the geometry, so moving
 * the mouse doesn't test two hundred thousand triangles.
 */
export function TowerTargets({ root, place, spread, onFloor, onHome }: Props) {
  const volumes = useMemo(() => measureHomes(root), [root]);
  const setHover = useExplorer((s) => s.setHover);
  const { floor: open, home: chosen } = place;

  useEffect(() => () => setHover(null), [open, setHover]);

  const floors = useMemo(() => {
    const merged = new Map<number, Box3>();
    for (const { floor, box } of volumes) merged.set(floor, (merged.get(floor) ?? new Box3()).union(box));
    return [...merged];
  }, [volumes]);

  if (open === null) {
    return (
      <>
        {floors.map(([floor, box]) => (
          <Target
            key={floor}
            box={box}
            rise={spread ? spreadOffset(floor) : 0}
            onPoint={(over) => setHover(over ? { floor, home: null } : null)}
            onPick={() => onFloor(floor)}
          />
        ))}
        <FloorLabel floors={floors} spread={spread} />
      </>
    );
  }
  return volumes
    .filter((v) => v.floor === open)
    .map(({ id, floor, box }) => (
      <group key={id}>
        {/* Only as tall as the furniture: seen from above, a full-height box would hide its neighbour. */}
        <Target
          box={new Box3(box.min, box.max.clone().setY(box.min.y + 1))}
          rise={0}
          onPoint={(over) => setHover(over ? { floor, home: id } : null)}
          onPick={() => onHome(id)}
        />
        <HomeLabel id={id} floor={floor} box={box} chosen={chosen?.id === id} quiet={chosen !== null && chosen.id !== id} onPick={onHome} />
      </group>
    ));
}

function Target({ box, rise, onPoint, onPick }: { box: Box3; rise: number; onPoint: (over: boolean) => void; onPick: () => void }) {
  const { size, centre } = useMemo(() => {
    const size = box.getSize(new Vector3());
    return { size: size.toArray(), centre: box.getCenter(new Vector3()) };
  }, [box]);
  const pointed = (over: boolean) => (event: ThreeEvent<PointerEvent>) => {
    if (event.pointerType === 'touch') return;
    event.stopPropagation();
    onPoint(over);
    const canvas = event.nativeEvent.target;
    if (canvas instanceof HTMLElement) canvas.style.cursor = over ? 'pointer' : '';
  };
  return (
    <mesh
      visible={false}
      position={[centre.x, centre.y + rise, centre.z]}
      onPointerOver={pointed(true)}
      onPointerOut={pointed(false)}
      onClick={(event) => {
        event.stopPropagation();
        if (event.delta > DRAG_PX) return;
        const canvas = event.nativeEvent.target;
        if (canvas instanceof HTMLElement) canvas.style.cursor = '';
        onPick();
      }}
    >
      <boxGeometry args={size} />
    </mesh>
  );
}

const at = new Vector3();
/** Height of the menu at the top of the page, and half a label. */
const MENU = 88;

/** Where a label belongs in the view, but never under the menu. */
function belowMenu(object: Object3D, camera: Camera, { width, height }: { width: number; height: number }): number[] {
  at.setFromMatrixPosition(object.matrixWorld).project(camera);
  return [((at.x + 1) / 2) * width, Math.max(MENU, ((1 - at.y) / 2) * height)];
}

/** Labels repeat what the panel beside the view already says, so assistive technology and the Tab key skip them. */
function Label({ position, children }: { position: [number, number, number]; children: ReactNode }) {
  return (
    <Html position={position} center zIndexRange={[5, 0]} calculatePosition={belowMenu} style={{ pointerEvents: 'none' }}>
      {children}
    </Html>
  );
}

function FloorLabel({ floors, spread }: { floors: [number, Box3][]; spread: boolean }) {
  const hover = useExplorer((s) => s.hover);
  const box = floors.find(([floor]) => floor === hover?.floor)?.[1];
  if (!hover || !box) return null;
  const free = countAvailable(homesOn(hover.floor));
  return (
    <Label position={[box.max.x + 1, (box.min.y + box.max.y) / 2 + (spread ? spreadOffset(hover.floor) : 0), box.max.z]}>
      <p className="translate-x-1/2 bg-water px-3 py-2 text-small leading-none whitespace-nowrap text-white">
        Floor {hover.floor}, {free} available
      </p>
    </Label>
  );
}

function HomeLabel({ id, floor, box, chosen, quiet, onPick }: { id: string; floor: number; box: Box3; chosen: boolean; quiet: boolean; onPick: (id: string) => void }) {
  const sold = homesOn(floor).find((h) => h.id === id)?.status === 'sold';
  return (
    <Label position={[(box.min.x + box.max.x) / 2, box.max.y + 0.6, box.min.z]}>
      <button
        type="button"
        tabIndex={-1}
        onClick={() => onPick(id)}
        className={`pointer-events-auto cursor-pointer px-3 py-2 text-center leading-none whitespace-nowrap transition-opacity ${
          chosen ? 'bg-lamp text-water' : 'bg-water text-white hover:bg-bronze'
        } ${quiet ? 'opacity-70' : ''}`}
      >
        <span className="block text-body leading-none tabular-nums">{id}</span>
        <span className="mt-1 block text-[0.9375rem] leading-none">{sold ? 'Sold' : 'Available'}</span>
      </button>
    </Label>
  );
}
