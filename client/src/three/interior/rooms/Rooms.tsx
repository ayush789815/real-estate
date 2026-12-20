import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { ApartmentPlan } from '@/data/apartments/plan';
import { filesByDistance, type RoomFileId } from '@/data/apartments/roomFiles';
import type { RoomChoice } from '@/data/apartments/roomSets';
import { useRooms } from '@/store/rooms';
import { disposeTree } from '@/three/core/dispose';
import { shadowRequest } from '@/three/core/frameClock';
import { UNREFLECTED_LAYER } from '@/three/core/layers';
import { ROOM } from '@/three/interior/roomMaterials';
import { prepareModel } from '@/three/materials/prepareModel';
import { loadGlb } from './loadGlb';
import { readRoom, type RoomParts } from './readRoom';
import { RoomLibrary } from './RoomLibrary';

interface Props {
  plan: ApartmentPlan;
  files: RoomChoice['files'];
  /** The room the visitor is in. Its neighbours load next. */
  room: string;
  /** Rooms behind more than this many doors are freed. Leave out to keep the whole home. */
  reach?: number;
  onRoom?: (file: RoomFileId, parts: RoomParts | null) => void;
}

/** A home's rooms: loaded nearest first, and all freed when this leaves the scene. */
export function Rooms({ plan, files, room, reach = Infinity, onRoom }: Props) {
  const group = useRef<Group>(null);
  const library = useRef<RoomLibrary<GLTF> | null>(null);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const tell = useRef(onRoom);
  useEffect(() => {
    tell.current = onRoom;
  }, [onRoom]);

  useEffect(() => {
    const parent = group.current!;
    camera.layers.enable(UNREFLECTED_LAYER);
    const rooms = new RoomLibrary<GLTF>({
      urls: Object.fromEntries(Object.entries(files).map(([id, f]) => [id, f.url])),
      load: async (url, signal, onBytes) => {
        const gltf = await loadGlb(url, signal, onBytes);
        prepareModel(gltf.scene, ROOM);
        // Preparing materials before the room appears keeps the picture from stopping when it does.
        if (!signal.aborted) await gl.compileAsync(gltf.scene, camera, scene);
        return gltf;
      },
      add: (file, gltf) => {
        const parts = readRoom(gltf.scene);
        parent.add(gltf.scene);
        shadowRequest.wanted = true;
        tell.current?.(file, parts);
      },
      // Out of the scene first: drawing a freed model would put it straight back on the GPU.
      remove: (file, gltf) => {
        gltf.scene.removeFromParent();
        disposeTree(gltf.scene);
        shadowRequest.wanted = true;
        tell.current?.(file, null);
      },
      changed: (states) => useRooms.setState({ states }),
    });
    library.current = rooms;
    useRooms.setState({ retry: (file) => rooms.retry(file) });
    return () => {
      library.current = null;
      rooms.clear();
      useRooms.setState({ states: {}, retry: () => undefined });
    };
  }, [files, gl, camera, scene]);

  const wanted = useMemo(
    () => filesByDistance(plan, room).filter((f) => f.doors <= reach).map((f) => f.file),
    [plan, room, reach],
  );
  useEffect(() => library.current?.want(wanted), [wanted, files, gl, camera, scene]);

  return <group ref={group} name="Rooms" />;
}
