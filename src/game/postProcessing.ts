import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import type { GraphicsQuality } from './types';

// Natural, crisp, glare-free tactical color grading pipeline (NO heavy bloom glow!).
// Automatically skipped on low quality and software WebGL for steady mobile FPS.

const NaturalGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.14 },
    uWarmth: { value: 0.01 },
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
    uniform float uVignette;
    uniform float uWarmth;
    uniform float uStormTint;
    varying vec2 vUv;

    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, 0.90);
      vec3 warm = vec3(1.0 + uWarmth, 1.0, 1.0 - uWarmth * 0.5);
      col *= warm;
      col = clamp((col - 0.5) * 1.04 + 0.5, 0.0, 1.0);

      vec3 hazeColor = vec3(0.55, 0.52, 0.46);
      col = mix(col, col * 0.72 + hazeColor * 0.28, clamp(uStormTint * 0.35, 0.0, 0.35));

      float dist = length(vUv - 0.5);
      float vig = smoothstep(0.98, 0.38, dist);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export interface PostFXModulation {
  speedRatio: number;
  boosting: boolean;
  damageFlash: number;
  stormIntensity: number;
  energyPulse: number;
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
  _width: number,
  _height: number,
  isSoftwareGl: boolean,
  initialQuality: GraphicsQuality
): PostProcessingPipeline {
  let enabled = !isSoftwareGl && initialQuality === 'high';

  if (isSoftwareGl) {
    return {
      setSize: () => {},
      setQuality: () => {},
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

  const gradePass = new ShaderPass(NaturalGradeShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    setSize(w, h) {
      composer.setSize(Math.max(1, w), Math.max(1, h));
    },
    setQuality(q) {
      enabled = q === 'high';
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
      gradePass.uniforms.uWarmth.value = mod.isDesertMap ? 0.025 : 0.005;
      gradePass.uniforms.uStormTint.value = mod.stormIntensity;
      gradePass.uniforms.uVignette.value = 0.14 + mod.damageFlash * 0.24 + mod.stormIntensity * 0.12;
      composer.render();
    },
    dispose() {
      composer.dispose();
    },
  };
}
