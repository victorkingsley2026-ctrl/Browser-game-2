import * as THREE from 'three';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import type { MapAtmosphereConfig } from '../game/types';

export interface AtmosphereSystem {
  skyMesh: THREE.Mesh;
  stormGroup: THREE.Group;
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  update: (
    elapsed: number,
    dayProgress: number,
    stormZ: number,
    stormProximity: number,
    baseFogDensity: number,
    fog: THREE.FogExp2,
    sunLight: THREE.DirectionalLight
  ) => void;
  dispose: () => void;
}

export function createAtmosphere(
  textures: ProceduralTextureSet,
  config?: MapAtmosphereConfig,
  initialStormZ = 285
): AtmosphereSystem {
  const sunDirection = new THREE.Vector3(-0.56, 0.56, -0.61).normalize();
  const sunColor = new THREE.Color(config?.sunDay ?? '#fff4e0');

  const dayZenith = new THREE.Color(config?.zenithDay ?? '#2765a8');
  const dayMid = new THREE.Color(config?.midSkyDay ?? '#6ea4d8');
  const dayHorizon = new THREE.Color(config?.horizonDay ?? '#dce6ef');

  const goldZenith = new THREE.Color(config?.zenithGold ?? '#305482');
  const goldMid = new THREE.Color(config?.midSkyGold ?? '#8c96ab');
  const goldHorizon = new THREE.Color(config?.horizonGold ?? '#e6c9a2');

  const dayFog = new THREE.Color(config?.fogDay ?? '#d7d2c8');
  const goldFog = new THREE.Color(config?.fogGold ?? '#d8c4a6');
  const stormFog = new THREE.Color(config?.fogStorm ?? '#9c8468');

  const daySunCol = new THREE.Color(config?.sunDay ?? '#fff6e8');
  const goldSunCol = new THREE.Color(config?.sunGold ?? '#ffda9e');
  const wallTint = new THREE.Color(config?.stormWallColor ?? '#9c805e');
  const fogScale = config?.fogDensityScale ?? 1.0;

  const skyGeo = new THREE.SphereGeometry(940, 32, 22);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone() },
      uTime: { value: 0.0 },
      uZenithColor: { value: dayZenith.clone() },
      uMidSkyColor: { value: dayMid.clone() },
      uHorizonColor: { value: dayHorizon.clone() },
      uSunColor: { value: daySunCol.clone() },
      uStormMix: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uStormMix;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // Crisp natural blue daytime desert sky gradient
        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.24, h));
        sky = mix(sky, uZenithColor, smoothstep(0.22, 0.85, h));

        // Soft solar halo (subtle, zero artificial bloom blowout)
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        sky += uSunColor * pow(sunAmt, 12.0) * 0.16;
        sky += uSunColor * pow(sunAmt, 120.0) * 0.55;
        sky += vec3(1.0, 0.98, 0.92) * smoothstep(0.9985, 0.9995, sunAmt) * 1.1;

        // Realistic sunlit desert cumulus & high cirrus cloud layers
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.22) * 1.15 + vec2(uTime * 0.006, uTime * 0.003);
          float c1 = fbm(uv);
          float c2 = fbm(uv * 2.2 - vec2(uTime * 0.004, 0.0));
          float density = smoothstep(0.50, 0.78, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.04, 0.24, dir.y);
          vec3 cloudShadow = mix(vec3(0.66, 0.72, 0.80), uHorizonColor * 0.85, 0.35);
          vec3 cloudLit = vec3(0.99, 0.98, 0.96);
          float litAmt = smoothstep(0.45, 0.82, c1) * 0.55 + pow(sunAmt, 2.0) * 0.35 + 0.2;
          vec3 cloudColor = mix(cloudShadow, cloudLit, clamp(litAmt, 0.0, 1.0));
          sky = mix(sky, cloudColor, density * horizonFade * 0.68);
        }

        // Only darken slightly near the southern horizon as the real dust storm approaches
        float southFactor = smoothstep(0.35, 0.95, dir.z) * (1.0 - smoothstep(0.0, 0.3, h));
        vec3 dustTint = vec3(0.62, 0.52, 0.41);
        sky = mix(sky, dustTint, southFactor * 0.28 + uStormMix * 0.52);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;

  // Natural dusty tan-khaki sandstorm wall (not red!)
  const stormGroup = new THREE.Group();
  stormGroup.position.set(0, 0, initialStormZ);

  const stormTexMain = textures.stormWall;
  const stormTexSecond = textures.stormWall.clone();
  stormTexSecond.needsUpdate = true;
  stormTexSecond.offset.set(0.35, 0);

  const wallMatA = new THREE.MeshBasicMaterial({
    map: stormTexMain,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: new THREE.Color('#c2a582'),
    fog: true,
  });

  const wallMatB = new THREE.MeshBasicMaterial({
    map: stormTexSecond,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: new THREE.Color('#9c8264'),
    fog: true,
  });

  const curveGeoA = new THREE.CylinderGeometry(
    470,
    490,
    170,
    32,
    1,
    true,
    -Math.PI * 0.44,
    Math.PI * 0.88
  );
  const wallA = new THREE.Mesh(curveGeoA, wallMatA);
  wallA.position.set(0, 70, -464);
  stormGroup.add(wallA);

  const curveGeoB = new THREE.CylinderGeometry(
    435,
    460,
    140,
    28,
    1,
    true,
    -Math.PI * 0.44,
    Math.PI * 0.88
  );
  const wallB = new THREE.Mesh(curveGeoB, wallMatB);
  wallB.position.set(0, 54, -432);
  stormGroup.add(wallB);

  const surgeGeo = new THREE.PlaneGeometry(980, 70, 1, 1);
  const surgeMat = new THREE.MeshBasicMaterial({
    map: stormTexMain,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: new THREE.Color('#b69874'),
    fog: true,
  });
  const surgeMesh = new THREE.Mesh(surgeGeo, surgeMat);
  surgeMesh.position.set(0, 24, 6);
  stormGroup.add(surgeMesh);

  // Volumetric swirling sandstorm vortex dust particles
  const VORTEX_COUNT = 240;
  const vortexPositions = new Float32Array(VORTEX_COUNT * 3);
  const vortexSeeds = new Float32Array(VORTEX_COUNT * 3); // x: radius, y: baseHeight, z: phase
  for (let i = 0; i < VORTEX_COUNT; i++) {
    const spreadX = (Math.random() - 0.5) * 460;
    const baseY = 2 + Math.random() * 64;
    const spreadZ = -18 + Math.random() * 44;
    vortexPositions[i * 3] = spreadX;
    vortexPositions[i * 3 + 1] = baseY;
    vortexPositions[i * 3 + 2] = spreadZ;
    vortexSeeds[i * 3] = spreadX;
    vortexSeeds[i * 3 + 1] = baseY;
    vortexSeeds[i * 3 + 2] = Math.random() * Math.PI * 2;
  }
  const vortexGeo = new THREE.BufferGeometry();
  vortexGeo.setAttribute('position', new THREE.BufferAttribute(vortexPositions, 3));
  const vortexMat = new THREE.PointsMaterial({
    map: textures.dustPuff,
    color: wallTint.clone().lerp(new THREE.Color('#d2b48c'), 0.45),
    size: 16,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    sizeAttenuation: true,
    fog: true,
  });
  const stormVortex = new THREE.Points(vortexGeo, vortexMat);
  stormVortex.frustumCulled = false;
  stormGroup.add(stormVortex);

  stormGroup.position.z = initialStormZ;
  surgeMat.color.copy(wallTint).multiplyScalar(1.12);

  const _tmpFog = new THREE.Color();

  return {
    skyMesh,
    stormGroup,
    sunDirection,
    sunColor,
    update(elapsed, dayProgress, stormZ, stormProximity, baseFogDensity, fog, sunLight) {
      const gMix = THREE.MathUtils.clamp(dayProgress * 0.72, 0, 0.78);
      sunDirection
        .set(-0.56 - gMix * 0.14, THREE.MathUtils.lerp(0.56, 0.28, gMix), -0.61)
        .normalize();
      skyMat.uniforms.uSunDir.value.copy(sunDirection);
      skyMat.uniforms.uTime.value = elapsed;

      skyMat.uniforms.uZenithColor.value.copy(dayZenith).lerp(goldZenith, gMix);
      skyMat.uniforms.uMidSkyColor.value.copy(dayMid).lerp(goldMid, gMix);
      skyMat.uniforms.uHorizonColor.value.copy(dayHorizon).lerp(goldHorizon, gMix);
      sunColor.copy(daySunCol).lerp(goldSunCol, gMix);
      skyMat.uniforms.uSunColor.value.copy(sunColor);
      sunLight.color.copy(sunColor);

      stormGroup.position.z = stormZ;
      stormTexMain.offset.x = (elapsed * 0.036) % 1;
      stormTexSecond.offset.x = (0.35 - elapsed * 0.06) % 1;
      surgeMesh.position.y = 22 + Math.sin(elapsed * 1.4) * 3.2;

      const sMix = THREE.MathUtils.clamp(stormProximity, 0, 1);
      skyMat.uniforms.uStormMix.value = sMix;

      // Animate swirling volumetric dust vortex across storm front
      const attr = vortexGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const swirlSpeed = 0.85 + sMix * 1.35;
      for (let i = 0; i < VORTEX_COUNT; i++) {
        const bx = vortexSeeds[i * 3];
        const by = vortexSeeds[i * 3 + 1];
        const ph = vortexSeeds[i * 3 + 2];
        const t = elapsed * swirlSpeed + ph;
        arr[i * 3] = bx + Math.sin(t * 0.9) * 18 + Math.cos(t * 0.35) * 14;
        arr[i * 3 + 1] = by + Math.sin(t * 1.45) * 8;
        arr[i * 3 + 2] = Math.cos(t * 0.72) * 16 + Math.sin(t * 0.3) * 12;
      }
      attr.needsUpdate = true;
      vortexMat.opacity = 0.28 + sMix * 0.42;
      vortexMat.size = 15 + sMix * 12;

      _tmpFog.copy(dayFog).lerp(goldFog, gMix).lerp(stormFog, sMix * 0.85);
      fog.color.copy(_tmpFog);
      fog.density = baseFogDensity * fogScale + sMix * 0.0085;
    },
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      curveGeoA.dispose();
      curveGeoB.dispose();
      surgeGeo.dispose();
      wallMatA.dispose();
      wallMatB.dispose();
      surgeMat.dispose();
      stormTexSecond.dispose();
      vortexGeo.dispose();
      vortexMat.dispose();
    },
  };
}
