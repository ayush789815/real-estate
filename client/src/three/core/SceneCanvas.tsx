import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { NoToneMapping, PCFShadowMap } from 'three';
import { useExperience } from '@/store/experience';
import { AdaptiveQuality } from './AdaptiveQuality';
import { supportsWebGL2 } from './quality';
import { SceneBoundary } from './SceneBoundary';

interface Props {
  children: ReactNode;
  /** Stops rendering entirely, for scenes that have scrolled away. */
  active: boolean;
  fallback: ReactNode;
}

/**
 * The one way this site mounts a 3D scene: capability check, quality, loading,
 * lost graphics contexts and failure in one place. The canvas is hidden from
 * assistive technology; each section describes its own scene in text.
 */
export function SceneCanvas({ children, active, fallback }: Props) {
  const [supported] = useState(supportsWebGL2);
  const dpr = useExperience((s) => s.dpr);
  const setSceneError = useExperience((s) => s.setSceneError);

  useEffect(() => {
    if (!supported) setSceneError('unsupported');
  }, [supported, setSceneError]);

  if (!supported) return fallback;

  return (
    <SceneBoundary fallback={fallback} onError={() => setSceneError('download')}>
      <Canvas
        aria-hidden
        dpr={dpr}
        frameloop={active ? 'always' : 'never'}
        shadows={{ type: PCFShadowMap }}
        // Antialiasing and tone mapping both happen in the grading pass (see effects/Grade).
        gl={{ antialias: false, powerPreference: 'high-performance', stencil: false, toneMapping: NoToneMapping }}
        camera={{ fov: 32, near: 0.5, far: 6000 }}
      >
        <AdaptiveQuality active={active} />
        <Suspense fallback={null}>
          <ContextGuard>{children}</ContextGuard>
          <ReadySignal />
        </Suspense>
      </Canvas>
    </SceneBoundary>
  );
}

/**
 * Browsers can take the graphics context away at any time, most often on
 * phones. three.js re-uploads models and their textures by itself, but anything
 * that was *rendered* on the GPU (shadows, reflections, post-processing
 * buffers) comes back empty. So the scene is taken down when the context goes
 * and built again when it returns, which renders all of that afresh.
 */
function ContextGuard({ children }: { children: ReactNode }) {
  const gl = useThree((s) => s.gl);
  const setSceneError = useExperience((s) => s.setSceneError);
  const [alive, setAlive] = useState(true);

  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (event: Event) => {
      // Without this the browser never offers the context back.
      event.preventDefault();
      setAlive(false);
      setSceneError('paused');
    };
    // three.js registered its own listener first, so its state is already rebuilt here.
    const restored = () => {
      setAlive(true);
      setSceneError(null);
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
    };
  }, [gl, setSceneError]);

  return alive ? children : null;
}

/** Reports ready once the light is prepared and a few finished frames have been drawn. */
function ReadySignal() {
  const frames = useRef(0);
  const setSceneReady = useExperience((s) => s.setSceneReady);
  useEffect(() => () => setSceneReady(false), [setSceneReady]);
  useFrame(() => {
    if (frames.current > 4 || !useExperience.getState().lightReady) return;
    frames.current += 1;
    if (frames.current === 4) setSceneReady(true);
  });
  return null;
}
