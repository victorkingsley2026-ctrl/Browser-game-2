import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { GraphicsQuality } from './types';

// Dynamic post-processing pipeline providing selective sunlit bloom and radial
// chromatic aberration tailored for the desert & military outpost atmosphere.
// Automatically skipped on software WebGL renderers to prevent frame stalls.

const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    uAmount: { value: 0.0014 },
    uVignette: { value: 0.22 },
    uWarmth: { value: 0.04 },
    uStormTint: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uAmount;
    uniform float uVignette;
    uniform float uWarmth;
    uniform float uStormTint;
    varying vec2 vUv;

    void main() {
      vec2 offset = vUv - 0.5;
      float dist = length(offset);
      // Radial edge dispersion keeps center sharp while adding cinematic fringe on boost/storm/impact
      vec2 shift = offset * (dist * uAmount * 2.2);

      float r = texture2D(tDiffuse, clamp(vUv + shift, 0.0, 1.0)).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, clamp(vUv - shift, 0.0, 1.0)).b;
      vec3 col = vec3(r, g, b);

      // Subtle atmospheric golden-dust warmth & storm haze grade
      col.r *= 1.0 + uWarmth;
      col.b *= 1.0 - uWarmth * 0.65;
      vec3 stormColor = vec3(0.62, 0.51, 0.36);
      col = mix(col, col * 0.65 + stormColor * 0.35, clamp(uStormTint * 0.42, 0.0, 0.42));

      // Gentle optical vignette
      float vig = smoothstep(0.95, 0.32, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostFXModulation {
  speedRatio: number; // 0..1
  boosting: boolean;
  damageFlash: number; // 0..1
  stormIntensity: number; // 0..1
  energyPulse: number; // 0..1
  isDesertMap: boolean;
}

export interface PostProcessingPipeline {
  setSize: (width: number, height: number) => void;
  setQuality: (quality: GraphicsQuality) => void;
  setEnabled: (enabled: boolean) => void;
  isEnabled: () => boolean;
  render: (scene: THREE.Scene, camera: THREE.Camera, mod: PostFXModulation) => void;
  dispose: () => void;
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  width: number,
  height: number,
  isSoftwareGl: boolean,
  initialQuality: GraphicsQuality
): PostProcessingPipeline {
  let enabled = !isSoftwareGl && initialQuality !== 'low';
  let quality: GraphicsQuality = initialQuality;

  if (isSoftwareGl) {
    return {
      setSize: () => {},
      setQuality: (q) => {
        quality = q;
      },
      setEnabled: () => {},
      isEnabled: () => false,
      render: (sc, cam) => {
        renderer.render(sc, cam);
      },
      dispose: () => {},
    };
  }

  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // Half-resolution bloom target keeps mobile Android fillrate fast
  const halfW = Math.max(1, Math.floor(width * 0.5));
  const halfH = Math.max(1, Math.floor(height * 0.5));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(halfW, halfH),
    0.26,
    0.55,
    0.88
  );
  composer.addPass(bloomPass);

  const caPass = new ShaderPass(ChromaticAberrationShader);
  composer.addPass(caPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let smoothBloom = 0.24;
  let smoothCA = 0.0012;

  const applyQuality = (q: GraphicsQuality) => {
    quality = q;
    enabled = q !== 'low';
    bloomPass.enabled = q !== 'low';
    bloomPass.threshold = q === 'high' ? 0.84 : 0.9;
  };
  applyQuality(initialQuality);

  return {
    setSize(w, h) {
      const safeW = Math.max(1, w);
      const safeH = Math.max(1, h);
      composer.setSize(safeW, safeH);
      bloomPass.resolution.set(
        Math.max(1, Math.floor(safeW * 0.5)),
        Math.max(1, Math.floor(safeH * 0.5))
      );
    },
    setQuality(q) {
      applyQuality(q);
    },
    setEnabled(next) {
      enabled = next;
    },
    isEnabled() {
      return enabled;
    },
    render(sc, cam, mod) {
      if (!enabled) {
        renderer.render(sc, cam);
        return;
      }

      const baseBloom = quality === 'high' ? 0.34 : 0.22;
      const targetBloom =
        baseBloom +
        (mod.boosting ? 0.22 : 0) +
        mod.energyPulse * 0.38 +
        mod.speedRatio * 0.08 +
        mod.damageFlash * 0.14;

      const baseCA = quality === 'high' ? 0.0015 : 0.001;
      const targetCA =
        baseCA +
        mod.speedRatio * 0.0022 +
        (mod.boosting ? 0.0038 : 0) +
        mod.damageFlash * 0.0068 +
        mod.stormIntensity * 0.0035 +
        mod.energyPulse * 0.005;

      smoothBloom += (targetBloom - smoothBloom) * 0.16;
      smoothCA += (targetCA - smoothCA) * 0.2;

      bloomPass.strength = Math.min(0.85, smoothBloom);
      caPass.uniforms.uAmount.value = Math.min(0.014, smoothCA);
      caPass.uniforms.uWarmth.value = mod.isDesertMap ? 0.055 : 0.018;
      caPass.uniforms.uStormTint.value = mod.stormIntensity;
      caPass.uniforms.uVignette.value = 0.2 + mod.damageFlash * 0.22 + mod.stormIntensity * 0.14;

      composer.render();
    },
    dispose() {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}
