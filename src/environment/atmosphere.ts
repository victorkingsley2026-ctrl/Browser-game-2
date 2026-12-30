import * as THREE from 'three';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import type { MapAtmosphereConfig, WeatherId } from '../game/types';

// Natural glare-free atmosphere system with zero particle effects.
// Supports multiple weather conditions: clear, overcast, rain, fog, snow, sandstorm.

export interface AtmosphereSystem {
  skyMesh: THREE.Mesh;
  stormGroup: THREE.Group;
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  setWeather: (weather: WeatherId) => void;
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

const WEATHER_PRESETS: Record<
  WeatherId,
  { skyMul: number; fogMul: number; fogTint: string; sunMul: number; overcast: number }
> = {
  clear: { skyMul: 1.0, fogMul: 0.72, fogTint: '#d6dde4', sunMul: 1.0, overcast: 0.0 },
  overcast: { skyMul: 0.8, fogMul: 1.25, fogTint: '#b4bcc4', sunMul: 0.65, overcast: 0.55 },
  rain: { skyMul: 0.68, fogMul: 1.75, fogTint: '#7f8b96', sunMul: 0.45, overcast: 0.78 },
  fog: { skyMul: 0.84, fogMul: 2.65, fogTint: '#cbd2d6', sunMul: 0.5, overcast: 0.68 },
  snow: { skyMul: 0.9, fogMul: 1.9, fogTint: '#dce4ea', sunMul: 0.62, overcast: 0.65 },
  sandstorm: { skyMul: 0.76, fogMul: 2.45, fogTint: '#c4ab8a', sunMul: 0.58, overcast: 0.72 },
};

export function createAtmosphere(
  textures: ProceduralTextureSet,
  config?: MapAtmosphereConfig,
  initialStormZ = 285
): AtmosphereSystem {
  const sunDirection = new THREE.Vector3(-0.62, 0.48, -0.62).normalize();
  const sunColor = new THREE.Color(config?.sunDay ?? '#f2efe6');

  const dayZenith = new THREE.Color(config?.zenithDay ?? '#2e66a0');
  const dayMid = new THREE.Color(config?.midSkyDay ?? '#6f9ec9');
  const dayHorizon = new THREE.Color(config?.horizonDay ?? '#cfd9e3');

  const goldZenith = new THREE.Color(config?.zenithGold ?? '#35547a');
  const goldMid = new THREE.Color(config?.midSkyGold ?? '#7c8a9e');
  const goldHorizon = new THREE.Color(config?.horizonGold ?? '#d8c3a5');

  const dayFog = new THREE.Color(config?.fogDay ?? '#d4d8dc');
  const goldFog = new THREE.Color(config?.fogGold ?? '#cfc2b0');
  const stormFog = new THREE.Color(config?.fogStorm ?? '#9c8a72');

  const daySunCol = new THREE.Color(config?.sunDay ?? '#f2efe6');
  const goldSunCol = new THREE.Color(config?.sunGold ?? '#e6cfa8');
  const wallTint = new THREE.Color(config?.stormWallColor ?? '#9e896c');
  const fogScale = config?.fogDensityScale ?? 0.9;

  let activeWeather: WeatherId = 'clear';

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
      uOvercast: { value: 0.0 },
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
      uniform float uOvercast;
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

        vec3 sky = mix(uHorizonColor, uMidSkyColor, smoothstep(0.0, 0.26, h));
        sky = mix(sky, uZenithColor, smoothstep(0.22, 0.85, h));

        // Controlled natural sun disc (no harsh glow or bloom blowout)
        float sunAmt = max(dot(dir, uSunDir), 0.0);
        float sunVisibility = 1.0 - uOvercast * 0.78;
        sky += uSunColor * pow(sunAmt, 18.0) * 0.08 * sunVisibility;
        sky += uSunColor * pow(sunAmt, 180.0) * 0.28 * sunVisibility;
        sky += vec3(0.95, 0.94, 0.90) * smoothstep(0.9990, 0.9997, sunAmt) * 0.45 * sunVisibility;

        // Soft natural cloud layers
        if (dir.y > 0.03) {
          vec2 uv = dir.xz / (dir.y + 0.24) * 1.12 + vec2(uTime * 0.005, uTime * 0.0025);
          float c1 = fbm(uv);
          float c2 = fbm(uv * 2.15 - vec2(uTime * 0.003, 0.0));
          float threshold = mix(0.50, 0.28, uOvercast);
          float density = smoothstep(threshold, threshold + 0.28, c1 * 0.72 + c2 * 0.28);
          float horizonFade = smoothstep(0.04, 0.22, dir.y);
          vec3 cloudShadow = mix(vec3(0.42, 0.46, 0.50), uHorizonColor * 0.68, 0.4);
          vec3 cloudLit = mix(vec3(0.84, 0.84, 0.82), vec3(0.68, 0.71, 0.74), uOvercast);
          float litAmt = smoothstep(0.42, 0.82, c1) * 0.5 + 0.25;
          vec3 cloudColor = mix(cloudShadow, cloudLit, clamp(litAmt, 0.0, 1.0));
          sky = mix(sky, cloudColor, density * horizonFade * mix(0.68, 0.9, uOvercast));
        }

        // Mute sky gently when storm/overcast increases
        vec3 stormTint = mix(vec3(0.55, 0.52, 0.48), uHorizonColor * 0.78, 0.35);
        sky = mix(sky, stormTint, uStormMix * 0.45);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;

  // Subtle horizon weather front wall (NO floating dust/particle points!)
  const stormGroup = new THREE.Group();
  stormGroup.position.set(0, 0, initialStormZ);

  const stormTexMain = textures.stormWall;
  const wallMatA = new THREE.MeshBasicMaterial({
    map: stormTexMain,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
    color: wallTint.clone(),
    fog: true,
  });
  const curveGeoA = new THREE.CylinderGeometry(
    470,
    490,
    130,
    28,
    1,
    true,
    -Math.PI * 0.44,
    Math.PI * 0.88
  );
  const wallA = new THREE.Mesh(curveGeoA, wallMatA);
  wallA.position.set(0, 56, -464);
  stormGroup.add(wallA);

  const _tmpFog = new THREE.Color();
  const _weatherFogCol = new THREE.Color();
  const _tmpZen = new THREE.Color();
  const _tmpMid = new THREE.Color();
  const _tmpHor = new THREE.Color();

  return {
    skyMesh,
    stormGroup,
    sunDirection,
    sunColor,
    setWeather(weather) {
      activeWeather = weather;
    },
    update(elapsed, dayProgress, stormZ, stormProximity, baseFogDensity, fog, sunLight) {
      const wp = WEATHER_PRESETS[activeWeather];
      // dayProgress wraps 0..1 smoothly: 0.0 = morning/day, 0.45 = sunset, 0.7 = night, 0.95 = dawn
      const cyc = ((dayProgress % 1) + 1) % 1;
      const sunAngle = cyc * Math.PI * 2;
      const elev = Math.sin(sunAngle + 0.55); // +1 noon -> 0 sunset -> -1 midnight
      const dayFactor = THREE.MathUtils.clamp((elev + 0.12) / 0.55, 0, 1);
      const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(elev - 0.06) / 0.34, 0, 1);
      const nightFactor = THREE.MathUtils.clamp((-elev - 0.05) / 0.4, 0, 1);

      sunDirection
        .set(Math.cos(sunAngle + 0.55) * 0.82, Math.max(-0.25, elev * 0.82), -0.58)
        .normalize();
      skyMat.uniforms.uSunDir.value.copy(sunDirection);
      skyMat.uniforms.uTime.value = elapsed;
      skyMat.uniforms.uOvercast.value = THREE.MathUtils.lerp(
        skyMat.uniforms.uOvercast.value,
        wp.overcast,
        0.04
      );

      _weatherFogCol.set(wp.fogTint);
      const nightZen = new THREE.Color('#091322');
      const nightMid = new THREE.Color('#132238');
      const nightHor = new THREE.Color('#202d3e');

      _tmpZen
        .copy(dayZenith)
        .lerp(goldZenith, sunsetFactor * 0.85)
        .lerp(nightZen, nightFactor * 0.9)
        .lerp(_weatherFogCol, wp.overcast * 0.42 * dayFactor);
      _tmpMid
        .copy(dayMid)
        .lerp(goldMid, sunsetFactor * 0.85)
        .lerp(nightMid, nightFactor * 0.9)
        .lerp(_weatherFogCol, wp.overcast * 0.48 * dayFactor);
      _tmpHor
        .copy(dayHorizon)
        .lerp(goldHorizon, sunsetFactor * 0.9)
        .lerp(nightHor, nightFactor * 0.85)
        .lerp(_weatherFogCol, wp.overcast * 0.52 * dayFactor);

      skyMat.uniforms.uZenithColor.value.copy(_tmpZen).multiplyScalar(wp.skyMul);
      skyMat.uniforms.uMidSkyColor.value.copy(_tmpMid).multiplyScalar(wp.skyMul);
      skyMat.uniforms.uHorizonColor.value.copy(_tmpHor).multiplyScalar(wp.skyMul);

      sunColor.copy(daySunCol).lerp(goldSunCol, sunsetFactor * 0.92).lerp(new THREE.Color('#8da9cf'), nightFactor * 0.8);
      skyMat.uniforms.uSunColor.value.copy(sunColor);
      sunLight.color.copy(sunColor);
      sunLight.intensity = THREE.MathUtils.lerp(0.32, 1.85, dayFactor) * wp.sunMul;

      stormGroup.position.z = stormZ;
      stormGroup.visible = activeWeather === 'sandstorm' || stormProximity > 0.25;
      stormTexMain.offset.x = (elapsed * 0.024) % 1;

      const sMix = THREE.MathUtils.clamp(stormProximity, 0, 1);
      skyMat.uniforms.uStormMix.value = Math.max(sMix, activeWeather === 'sandstorm' ? 0.55 : 0);

      _tmpFog
        .copy(dayFog)
        .lerp(goldFog, sunsetFactor * 0.78)
        .lerp(nightHor, nightFactor * 0.82)
        .lerp(_weatherFogCol, wp.overcast * 0.68 * dayFactor)
        .lerp(stormFog, sMix * 0.68);
      fog.color.copy(_tmpFog);
      fog.density = baseFogDensity * fogScale * wp.fogMul + sMix * 0.0055;
    },
    dispose() {
      skyGeo.dispose();
      skyMat.dispose();
      curveGeoA.dispose();
      wallMatA.dispose();
    },
  };
}
