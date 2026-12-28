import { useEffect, useRef } from 'react';
import { GameEngine } from '../game/engine';
import type { GraphicsQuality, HudSnapshot } from '../game/types';

interface GameViewportProps {
  initialQuality: GraphicsQuality;
  onEngineReady: (engine: GameEngine | null) => void;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToggleMap: () => void;
  onContextLost: () => void;
}

export function GameViewport({
  initialQuality,
  onEngineReady,
  onHudUpdate,
  onToggleMap,
  onContextLost,
}: GameViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hudCallbackRef = useRef(onHudUpdate);
  const engineReadyRef = useRef(onEngineReady);
  const toggleMapRef = useRef(onToggleMap);
  const contextLostRef = useRef(onContextLost);

  hudCallbackRef.current = onHudUpdate;
  engineReadyRef.current = onEngineReady;
  toggleMapRef.current = onToggleMap;
  contextLostRef.current = onContextLost;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new GameEngine(container, initialQuality, {
      onHudUpdate: (snap) => hudCallbackRef.current(snap),
      onToggleMap: () => toggleMapRef.current(),
      onWebGLContextLost: () => contextLostRef.current(),
    });
    engineReadyRef.current(engine);

    return () => {
      engineReadyRef.current(null);
      engine.dispose();
    };
    // Mount WebGL canvas once so React HUD updates never tear down the scene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 h-full w-full overflow-hidden bg-[#1a140f]"
      aria-label="Desert Outrun 3D viewport"
    />
  );
}
