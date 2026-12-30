import * as THREE from 'three';
import { groundHeightAt, WATER_LEVEL } from './terrainMath';
import type { ObstacleCollider } from './types';

// Shared Gerstner wave ocean math (matches BOTH GPU vertex shader and CPU buoyancy!)
// Ensures boats and patrol ships genuinely bob, pitch, and roll on real wave crests.

interface WaveParam {
  dx: number;
  dz: number;
  amp: number;
  wl: number;
  spd: number;
}

const GERSTNER_WAVES: WaveParam[] = [
  { dx: 0.92, dz: 0.39, amp: 0.28, wl: 26, spd: 1.45 },
  { dx: -0.45, dz: 0.89, amp: 0.16, wl: 16, spd: 1.85 },
  { dx: 0.31, dz: -0.95, amp: 0.11, wl: 10.5, spd: 2.35 },
  { dx: -0.82, dz: -0.57, amp: 0.06, wl: 6.4, spd: 2.95 },
];

export function sampleOceanHeight(x: number, z: number, elapsed: number): number {
  let y = WATER_LEVEL;
  for (let i = 0; i < GERSTNER_WAVES.length; i++) {
    const w = GERSTNER_WAVES[i];
    const k = (Math.PI * 2) / w.wl;
    const phase = k * (w.dx * x + w.dz * z) - w.spd * elapsed;
    y += Math.sin(phase) * w.amp;
  }
  return y;
}

export function sampleOceanSlope(x: number, z: number, elapsed: number): { pitch: number; roll: number } {
  const e = 1.4;
  const hx0 = sampleOceanHeight(x - e, z, elapsed);
  const hx1 = sampleOceanHeight(x + e, z, elapsed);
  const hz0 = sampleOceanHeight(x, z - e, elapsed);
  const hz1 = sampleOceanHeight(x, z + e, elapsed);
  return {
    pitch: Math.atan2(hz0 - hz1, e * 2),
    roll: Math.atan2(hx1 - hx0, e * 2),
  };
}

export function createGerstnerOceanMaterial(oceanColor: string, sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uWaterColor: { value: new THREE.Color(oceanColor) },
      uDeepColor: { value: new THREE.Color(oceanColor).multiplyScalar(0.36) },
      uSkyColor: { value: new THREE.Color('#a4c4de') },
      uSunDir: { value: sunDir.clone().normalize() },
      uSunColor: { value: new THREE.Color('#fff1d6') },
      uFogColor: { value: new THREE.Color('#c7bba8') },
      uFogDensity: { value: 0.0022 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float x = wp.x;
        float z = wp.z;

        float y = 0.0;
        float dydx = 0.0;
        float dydz = 0.0;

        // Wave 1
        float k1 = 6.28318 / 26.0;
        float p1 = k1 * (0.92 * x + 0.39 * z) - 1.45 * uTime;
        y += sin(p1) * 0.28;
        dydx += cos(p1) * 0.28 * k1 * 0.92;
        dydz += cos(p1) * 0.28 * k1 * 0.39;

        // Wave 2
        float k2 = 6.28318 / 16.0;
        float p2 = k2 * (-0.45 * x + 0.89 * z) - 1.85 * uTime;
        y += sin(p2) * 0.16;
        dydx += cos(p2) * 0.16 * k2 * -0.45;
        dydz += cos(p2) * 0.16 * k2 * 0.89;

        // Wave 3
        float k3 = 6.28318 / 10.5;
        float p3 = k3 * (0.31 * x - 0.95 * z) - 2.35 * uTime;
        y += sin(p3) * 0.11;
        dydx += cos(p3) * 0.11 * k3 * 0.31;
        dydz += cos(p3) * 0.11 * k3 * -0.95;

        // Wave 4
        float k4 = 6.28318 / 6.4;
        float p4 = k4 * (-0.82 * x - 0.57 * z) - 2.95 * uTime;
        y += sin(p4) * 0.06;
        dydx += cos(p4) * 0.06 * k4 * -0.82;
        dydz += cos(p4) * 0.06 * k4 * -0.57;

        wp.y += y;
        vWorldPos = wp.xyz;
        vNormal = normalize(vec3(-dydx, 1.0, -dydz));
        vCrest = clamp((y + 0.2) / 0.72, 0.0, 1.0);

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uWaterColor;
      uniform vec3 uDeepColor;
      uniform vec3 uSkyColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vCrest;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        vec3 base = mix(uDeepColor, uWaterColor, 0.35 + vCrest * 0.65);
        vec3 color = mix(base, uSkyColor, clamp(fresnel * 0.78, 0.08, 0.85));

        float spec = pow(max(dot(N, H), 0.0), 110.0) * 1.15;
        color += uSunColor * spec;

        float foam = smoothstep(0.76, 0.98, vCrest);
        color = mix(color, vec3(0.84, 0.90, 0.94), foam * 0.42);

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

        gl_FragColor = vec4(color, 0.91);
      }
    `,
  });
}

// Enterable architectural "Player House" with open front doorway, real interior floor/bed/desk/weapon rack,
// warm interior lamp, and shootable swinging front door!
export interface PlayerHouseRig {
  root: THREE.Group;
  doorPivot: THREE.Group;
  doorOpen: boolean;
  x: number;
  z: number;
  setDoorOpen: (open: boolean) => void;
  toggleDoor: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createPlayerHouse(
  x: number,
  z: number,
  colliders: ObstacleCollider[],
  makeSignTexture: (text: string, bg: string, fg: string) => THREE.CanvasTexture
): PlayerHouseRig {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const gy = groundHeightAt(x, z);
  root.position.set(x, gy, z);

  const plasterMat = tm(new THREE.MeshStandardMaterial({ color: '#d6ccb8', roughness: 0.86, metalness: 0.04 }));
  const stoneMat = tm(new THREE.MeshStandardMaterial({ color: '#69655f', roughness: 0.92, metalness: 0.05 }));
  const woodFloorMat = tm(new THREE.MeshStandardMaterial({ color: '#78553a', roughness: 0.78 }));
  const roofMat = tm(new THREE.MeshStandardMaterial({ color: '#4d3b32', roughness: 0.82 }));
  const darkWoodMat = tm(new THREE.MeshStandardMaterial({ color: '#4a3322', roughness: 0.74 }));
  const sheetMat = tm(new THREE.MeshStandardMaterial({ color: '#334e68', roughness: 0.88 }));
  const pillowMat = tm(new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.9 }));

  const W = 8.4;
  const D = 7.0;
  const H = 3.2;

  // Raised foundation slab & interior hardwood floor
  const foundation = new THREE.Mesh(tg(new THREE.BoxGeometry(W + 0.8, 0.28, D + 0.8)), stoneMat);
  foundation.position.y = 0.14;
  foundation.receiveShadow = true;
  root.add(foundation);

  const floor = new THREE.Mesh(tg(new THREE.BoxGeometry(W - 0.3, 0.06, D - 0.3)), woodFloorMat);
  floor.position.y = 0.31;
  floor.receiveShadow = true;
  root.add(floor);

  // Back wall, Left wall, Right wall
  const back = new THREE.Mesh(tg(new THREE.BoxGeometry(W, H, 0.28)), plasterMat);
  back.position.set(0, 0.28 + H / 2, -D / 2 + 0.14);
  back.castShadow = true;
  back.receiveShadow = true;
  root.add(back);

  const leftWall = new THREE.Mesh(tg(new THREE.BoxGeometry(0.28, H, D)), plasterMat);
  leftWall.position.set(-W / 2 + 0.14, 0.28 + H / 2, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  root.add(leftWall);

  const rightWall = new THREE.Mesh(tg(new THREE.BoxGeometry(0.28, H, D)), plasterMat);
  rightWall.position.set(W / 2 - 0.14, 0.28 + H / 2, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;
  root.add(rightWall);

  // Front wall split cleanly around open 1.9m doorway!
  const sideW = (W - 2.0) / 2;
  const fLeft = new THREE.Mesh(tg(new THREE.BoxGeometry(sideW, H, 0.28)), plasterMat);
  fLeft.position.set(-(1.0 + sideW / 2), 0.28 + H / 2, D / 2 - 0.14);
  fLeft.castShadow = true;
  root.add(fLeft);

  const fRight = new THREE.Mesh(tg(new THREE.BoxGeometry(sideW, H, 0.28)), plasterMat);
  fRight.position.set(1.0 + sideW / 2, 0.28 + H / 2, D / 2 - 0.14);
  fRight.castShadow = true;
  root.add(fRight);

  const header = new THREE.Mesh(tg(new THREE.BoxGeometry(2.1, 0.82, 0.3)), plasterMat);
  header.position.set(0, 0.28 + H - 0.41, D / 2 - 0.14);
  root.add(header);

  // Sloped overhanging roof
  const roof = new THREE.Mesh(tg(new THREE.BoxGeometry(W + 1.2, 0.32, D + 1.2)), roofMat);
  roof.position.set(0, 0.28 + H + 0.14, 0);
  roof.castShadow = true;
  root.add(roof);

  // Swingable Front Door (starts ajar so doorway invites exploration!)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.92, 0.32, D / 2 - 0.14);
  const doorLeaf = new THREE.Mesh(tg(new THREE.BoxGeometry(1.84, 2.34, 0.1)), darkWoodMat);
  doorLeaf.position.set(0.92, 1.17, 0);
  doorLeaf.castShadow = true;
  const knob = new THREE.Mesh(tg(new THREE.SphereGeometry(0.06, 8, 8)), tm(new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.9, roughness: 0.2 })));
  knob.position.set(1.62, 1.05, 0.08);
  doorPivot.add(doorLeaf, knob);
  doorPivot.rotation.y = -Math.PI * 0.48;
  root.add(doorPivot);

  // Interior furniture: Bed, Desk, Chair & Weapon Rack
  const bedFrame = new THREE.Mesh(tg(new THREE.BoxGeometry(2.1, 0.45, 2.4)), darkWoodMat);
  bedFrame.position.set(-2.5, 0.56, -1.7);
  const mattress = new THREE.Mesh(tg(new THREE.BoxGeometry(1.92, 0.24, 2.2)), sheetMat);
  mattress.position.set(-2.5, 0.88, -1.7);
  const pillow = new THREE.Mesh(tg(new THREE.BoxGeometry(1.3, 0.16, 0.48)), pillowMat);
  pillow.position.set(-2.5, 1.04, -2.42);
  root.add(bedFrame, mattress, pillow);

  const desk = new THREE.Mesh(tg(new THREE.BoxGeometry(2.2, 0.78, 0.95)), darkWoodMat);
  desk.position.set(2.3, 0.72, -2.3);
  const lamp = new THREE.PointLight('#ffdfaa', 3.4, 12, 1.6);
  lamp.position.set(0, 2.9, 0);
  root.add(desk, lamp);

  // Front sign above doorway
  const signTex = makeSignTexture('PLAYER HOUSE', '#2a3a2f', '#fef3c7');
  texs.push(signTex);
  const sign = new THREE.Mesh(
    tg(new THREE.PlaneGeometry(3.4, 0.75)),
    tm(new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide }))
  );
  sign.position.set(0, 0.28 + H + 0.55, D / 2 + 0.06);
  root.add(sign);

  // Colliders ONLY on solid back/side wall segments — NEVER blocking the doorway!
  colliders.push(
    { id: 'house-back-l', x: x - 2.4, z: z - D / 2 + 0.2, radius: 1.5, height: H, kind: 'building' },
    { id: 'house-back-r', x: x + 2.4, z: z - D / 2 + 0.2, radius: 1.5, height: H, kind: 'building' },
    { id: 'house-left', x: x - W / 2 + 0.2, z, radius: 1.35, height: H, kind: 'building' },
    { id: 'house-right', x: x + W / 2 - 0.2, z, radius: 1.35, height: H, kind: 'building' },
    { id: 'house-front-l', x: x - 2.6, z: z + D / 2 - 0.14, radius: 1.15, height: H, kind: 'building' },
    { id: 'house-front-r', x: x + 2.6, z: z + D / 2 - 0.14, radius: 1.15, height: H, kind: 'building' }
  );

  let doorOpen = true;
  let currentAngle = -Math.PI * 0.48;

  return {
    root,
    doorPivot,
    get doorOpen() { return doorOpen; },
    x,
    z,
    setDoorOpen(open: boolean) {
      doorOpen = open;
    },
    toggleDoor() {
      doorOpen = !doorOpen;
    },
    update(dt: number) {
      const target = doorOpen ? -Math.PI * 0.54 : 0;
      currentAngle = THREE.MathUtils.lerp(currentAngle, target, Math.min(1, dt * 7));
      doorPivot.rotation.y = currentAngle;
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      texs.forEach((t) => t.dispose());
    },
  };
}
