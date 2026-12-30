import * as THREE from 'three';

// Real Effekseer for WebGL (WASM) runtime bridge.
// Loads /effekseer/effekseer.min.js + /effekseer/effekseer.wasm (installed from @zaniar/effekseer-webgl-wasm)
// and real compiled .efk / .efkefc runtime files from /assets/effects/.

interface EffekseerHandle {
  exists: boolean;
  setLocation: (x: number, y: number, z: number) => void;
  setScale: (x: number, y: number, z: number) => void;
  setRotation: (x: number, y: number, z: number) => void;
  stop: () => void;
}

interface EffekseerEffect {
  isLoaded: boolean;
}

interface EffekseerContext {
  init: (
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    settings?: { instanceMaxCount?: number; squareMaxCount?: number; enableExtensionsByDefault?: boolean }
  ) => void;
  loadEffect: (
    path: string,
    scale?: number,
    onload?: () => void,
    onerror?: (msg: string, url: string) => void
  ) => EffekseerEffect;
  play: (effect: EffekseerEffect, x: number, y: number, z: number) => EffekseerHandle | null;
  setProjectionMatrix: (mat: Float32Array | number[]) => void;
  setCameraMatrix: (mat: Float32Array | number[]) => void;
  update: (deltaFrames: number) => void;
  draw: () => void;
  releaseEffect: (effect: EffekseerEffect) => void;
  stopAll: () => void;
}

interface EffekseerGlobal {
  initRuntime: (wasmPath: string, onload: () => void, onerror: () => void) => void;
  createContext: () => EffekseerContext;
  releaseContext: (ctx: EffekseerContext) => void;
}

declare global {
  interface Window {
    effekseer?: EffekseerGlobal;
  }
}

export type EffekseerEffectId =
  | 'impact'
  | 'dustBurst'
  | 'energyRing'
  | 'ambientLight'
  | 'windStreak';

export interface EffekseerManager {
  isReady: () => boolean;
  spawn: (
    id: EffekseerEffectId,
    x: number,
    y: number,
    z: number,
    scale?: number
  ) => void;
  render: (camera: THREE.Camera, dt: number) => void;
  stopAll: () => void;
  dispose: () => void;
}

let scriptLoadPromise: Promise<EffekseerGlobal | null> | null = null;
let runtimeInitPromise: Promise<boolean> | null = null;

function loadEffekseerScript(): Promise<EffekseerGlobal | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.effekseer) return Promise.resolve(window.effekseer);
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = '/effekseer/effekseer.min.js';
    script.async = true;
    script.onload = () => resolve(window.effekseer ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return scriptLoadPromise;
}

function initEffekseerRuntime(efk: EffekseerGlobal): Promise<boolean> {
  if (runtimeInitPromise) return runtimeInitPromise;
  runtimeInitPromise = new Promise((resolve) => {
    efk.initRuntime(
      '/effekseer/effekseer.wasm',
      () => resolve(true),
      () => resolve(false)
    );
  });
  return runtimeInitPromise;
}

const EFFECT_FILES: Record<EffekseerEffectId, string> = {
  impact: '/assets/effects/Blow1.efkefc',
  dustBurst: '/assets/effects/Simple_Sprite_FixedYAxis.efk',
  energyRing: '/assets/effects/Simple_Ring_Shape2.efk',
  ambientLight: '/assets/effects/Light.efkefc',
  windStreak: '/assets/effects/Simple_Ring_Shape1.efk',
};

export async function createEffekseerManager(
  renderer: THREE.WebGLRenderer,
  lowMemory: boolean
): Promise<EffekseerManager> {
  const noop: EffekseerManager = {
    isReady: () => false,
    spawn: () => {},
    render: () => {},
    stopAll: () => {},
    dispose: () => {},
  };

  const efk = await loadEffekseerScript();
  if (!efk) return noop;
  const ok = await initEffekseerRuntime(efk);
  if (!ok) return noop;

  let ctx: EffekseerContext | null = null;
  const effects = new Map<EffekseerEffectId, EffekseerEffect>();
  let disposed = false;

  try {
    ctx = efk.createContext();
    ctx.init(renderer.getContext(), {
      instanceMaxCount: lowMemory ? 600 : 1400,
      squareMaxCount: lowMemory ? 1024 : 2400,
      enableExtensionsByDefault: true,
    });
  } catch {
    return noop;
  }

  for (const [id, url] of Object.entries(EFFECT_FILES) as Array<[EffekseerEffectId, string]>) {
    try {
      const fx = ctx.loadEffect(url, 1.0);
      effects.set(id, fx);
    } catch {
      // Ignore individual effect load failure without breaking game
    }
  }

  return {
    isReady: () => !disposed && ctx !== null,
    spawn(id, x, y, z, scale = 1.0) {
      if (disposed || !ctx) return;
      const fx = effects.get(id);
      if (!fx || !fx.isLoaded) return;
      try {
        const handle = ctx.play(fx, x, y, z);
        if (handle && scale !== 1.0) {
          handle.setScale(scale, scale, scale);
        }
      } catch {
        // Ignore transient playback issues
      }
    },
    render(camera, dt) {
      if (disposed || !ctx) return;
      try {
        ctx.update(Math.min(2.5, Math.max(0.25, dt * 60)));
        ctx.setProjectionMatrix(camera.projectionMatrix.elements);
        ctx.setCameraMatrix(camera.matrixWorldInverse.elements);
        ctx.draw();
        // Reset WebGL state changed by Effekseer so Three.js continues rendering cleanly
        renderer.resetState();
      } catch {
        // Keep game loop alive on WebGL edge cases
      }
    },
    stopAll() {
      ctx?.stopAll();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (ctx) {
        try {
          ctx.stopAll();
          for (const fx of effects.values()) {
            ctx.releaseEffect(fx);
          }
          effects.clear();
          efk.releaseContext(ctx);
        } catch {
          // ignore
        }
        ctx = null;
      }
    },
  };
}
