import * as THREE from 'three';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';

interface DustParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  darkness: number; // 0 = silty dust, 1 = dark exhaust soot smoke
}

export interface DustSystem {
  points: THREE.Points;
  ambientPoints: THREE.Points;
  emit: (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life?: number) => void;
  emitExhaust: (x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, life?: number) => void;
  update: (dt: number, elapsed: number, focusX: number, focusY: number, focusZ: number, stormFactor: number) => void;
  reset: () => void;
  dispose: () => void;
}

export function createDustSystem(
  textures: ProceduralTextureSet,
  poolSize: number,
  ambientCount: number
): DustSystem {
  // --- Wheel rooster-tail & impact dust pool ---
  const positions = new Float32Array(poolSize * 3);
  const alphas = new Float32Array(poolSize);
  const sizes = new Float32Array(poolSize);
  const darknesses = new Float32Array(poolSize);

  const particles: DustParticle[] = [];
  for (let i = 0; i < poolSize; i++) {
    positions[i * 3 + 1] = -500;
    particles.push({
      x: 0,
      y: -500,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 99,
      life: 1,
      size: 1,
      grow: 2,
      darkness: 0,
    });
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  dustGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  dustGeo.setAttribute('aDark', new THREE.BufferAttribute(darknesses, 1));

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uMap: { value: textures.dustPuff },
      uColor: { value: new THREE.Color('#a49680') },
      uSmokeColor: { value: new THREE.Color('#282a2c') },
    },
    vertexShader: `
      attribute float aAlpha;
      attribute float aSize;
      attribute float aDark;
      varying float vAlpha;
      varying float vDark;
      void main() {
        vAlpha = aAlpha;
        vDark = aDark;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (280.0 / max(-mvPosition.z, 1.0));
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform vec3 uSmokeColor;
      varying float vAlpha;
      varying float vDark;
      void main() {
        if (vAlpha <= 0.01) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        vec3 base = mix(uColor, uSmokeColor, vDark);
        gl_FragColor = vec4(base * tex.rgb, tex.a * vAlpha);
      }
    `,
  });

  const points = new THREE.Points(dustGeo, dustMat);
  points.frustumCulled = false;

  // --- Ambient windblown desert sand motes ---
  const ambPos = new Float32Array(ambientCount * 3);
  const ambOffset: Array<{ ox: number; oy: number; oz: number; speed: number }> = [];
  for (let i = 0; i < ambientCount; i++) {
    const ox = (Math.random() - 0.5) * 90;
    const oy = Math.random() * 14;
    const oz = (Math.random() - 0.5) * 90;
    ambPos[i * 3] = ox;
    ambPos[i * 3 + 1] = oy;
    ambPos[i * 3 + 2] = oz;
    ambOffset.push({ ox, oy, oz, speed: 4.5 + Math.random() * 7.5 });
  }
  const ambGeo = new THREE.BufferGeometry();
  ambGeo.setAttribute('position', new THREE.BufferAttribute(ambPos, 3));
  const ambMat = new THREE.PointsMaterial({
    color: '#e0d2bc',
    map: textures.dustPuff,
    size: 0.9,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const ambientPoints = new THREE.Points(ambGeo, ambMat);
  ambientPoints.frustumCulled = false;

  let cursor = 0;

  return {
    points,
    ambientPoints,
    emit(x, y, z, vx, vy, vz, size, life = 1.15) {
      const p = particles[cursor];
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.age = 0;
      p.life = life;
      p.size = size;
      p.grow = size * 2.1;
      p.darkness = 0;
      cursor = (cursor + 1) % poolSize;
    },
    emitExhaust(x, y, z, vx, vy, vz, size, life = 0.85) {
      const p = particles[cursor];
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.age = 0;
      p.life = life;
      p.size = size;
      p.grow = size * 2.8;
      p.darkness = 0.92;
      cursor = (cursor + 1) % poolSize;
    },
    update(dt, elapsed, focusX, focusY, focusZ, stormFactor) {
      const posAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      const alphaAttr = dustGeo.attributes.aAlpha as THREE.BufferAttribute;
      const sizeAttr = dustGeo.attributes.aSize as THREE.BufferAttribute;
      const darkAttr = dustGeo.attributes.aDark as THREE.BufferAttribute;

      for (let i = 0; i < poolSize; i++) {
        const p = particles[i];
        if (p.age >= p.life) {
          alphaAttr.setX(i, 0);
          continue;
        }
        p.age += dt;
        const t = p.age / p.life;
        if (t >= 1) {
          posAttr.setY(i, -500);
          alphaAttr.setX(i, 0);
          continue;
        }
        // Subtle wind pushing dust north (-Z) and slightly east (+X)
        p.vx += (1.2 + stormFactor * 6.5) * dt * 0.4;
        p.vz -= (2.8 + stormFactor * 10.0) * dt * 0.4;
        p.vy += (p.darkness > 0.5 ? 1.15 : 0.65) * dt;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;

        posAttr.setXYZ(i, p.x, p.y, p.z);
        alphaAttr.setX(i, (1 - t) * (1 - t) * (p.darkness > 0.5 ? 0.46 : 0.58));
        sizeAttr.setX(i, p.size + p.grow * t);
        darkAttr.setX(i, p.darkness);
      }

      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      darkAttr.needsUpdate = true;

      // Update ambient windblown desert dust around camera/buggy
      const ambAttr = ambGeo.attributes.position as THREE.BufferAttribute;
      const windSpeedMul = 1 + stormFactor * 2.8;
      ambMat.opacity = 0.28 + stormFactor * 0.34;
      ambMat.size = 0.85 + stormFactor * 1.1;

      for (let i = 0; i < ambientCount; i++) {
        const a = ambOffset[i];
        a.oz -= a.speed * windSpeedMul * dt;
        a.ox += a.speed * 0.35 * windSpeedMul * dt;
        if (a.oz < -45) a.oz += 90;
        if (a.ox > 45) a.ox -= 90;
        ambAttr.setXYZ(
          i,
          focusX + a.ox,
          focusY + a.oy + Math.sin(elapsed * 1.5 + i) * 0.4,
          focusZ + a.oz
        );
      }
      ambAttr.needsUpdate = true;
    },
    reset() {
      const posAttr = dustGeo.attributes.position as THREE.BufferAttribute;
      const alphaAttr = dustGeo.attributes.aAlpha as THREE.BufferAttribute;
      for (let i = 0; i < poolSize; i++) {
        particles[i].age = 99;
        posAttr.setY(i, -500);
        alphaAttr.setX(i, 0);
      }
      posAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
    },
    dispose() {
      dustGeo.dispose();
      dustMat.dispose();
      ambGeo.dispose();
      ambMat.dispose();
    },
  };
}
