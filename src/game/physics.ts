import { VEHICLE_SPEC } from './constants';
import {
  drivableSurfaceHeightAt,
  groundNormalAt,
  highwayCenterX,
  isPointOnRoad,
} from './terrainMath';
import type { CharacterDef, InputState, LoadoutStats, ObstacleCollider, WorldMapDef } from './types';

export const FIXED_PHYSICS_DT = 1 / 60;

export interface VehiclePhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  forwardSpeed: number;
  lateralSpeed: number;
  steerAngle: number;
  wheelSpin: number;
  pitch: number;
  roll: number;
  heave: number;
  heaveVel: number;
  groundClearance: number;
  grounded: boolean;
  braking: boolean;
  boosting: boolean;
  isOnRoad: boolean;
  health: number;
  fuel: number;
  boost: number;
  distanceDriven: number;
  suspOffsets: [number, number, number, number];
  impactIntensity: number;
  lastImpactX: number;
  lastImpactZ: number;
  surfaceNormal: { x: number; y: number; z: number };
}

// Matches exact wheel indices & local coordinates in buggyModel.ts:
// [0] Wheel_FL (local -X, +Z), [1] Wheel_FR (local +X, +Z),
// [2] Wheel_RL (local -X, -Z), [3] Wheel_RR (local +X, -Z)
const WHEEL_LOCAL: Array<[number, number]> = [
  [-1.1, 1.47],
  [1.1, 1.47],
  [-1.12, -1.47],
  [1.12, -1.47],
];

const _nTmp = { x: 0, y: 1, z: 0 };
const _wHeights: [number, number, number, number] = [0, 0, 0, 0];

function computeWheelSupportGround(
  x: number,
  z: number,
  yaw: number,
  tireLift: number
): { centerGround: number; supportGround: number; maxWheelGround: number } {
  const sinY = Math.sin(yaw);
  const cosY = Math.cos(yaw);
  const centerGround = drivableSurfaceHeightAt(x, z);
  let sum = 0;
  let maxW = centerGround;

  for (let i = 0; i < 4; i++) {
    const [lx, lz] = WHEEL_LOCAL[i];
    // Three.js Ry(yaw) rotates local (lx, 0, lz) -> (cosY*lx + sinY*lz, 0, -sinY*lx + cosY*lz)
    const wx = x + cosY * lx + sinY * lz;
    const wz = z - sinY * lx + cosY * lz;
    const wh = drivableSurfaceHeightAt(wx, wz);
    _wHeights[i] = wh;
    sum += wh;
    if (wh > maxW) maxW = wh;
  }

  const wheelAvg = sum * 0.25;
  // Ensures vehicle sits naturally on all 4 wheels AND never penetrates crests, ridges, or road edges
  const supportGround = Math.max(centerGround, wheelAvg, maxW - 0.12) + tireLift;
  return { centerGround: centerGround + tireLift, supportGround, maxWheelGround: maxW + tireLift };
}

export function createInitialVehicleState(
  mapDef: WorldMapDef,
  tireRadiusScale = 1.0
): VehiclePhysicsState {
  const tireLift = (tireRadiusScale - 1.0) * VEHICLE_SPEC.wheelRadius;
  const { supportGround } = computeWheelSupportGround(
    mapDef.startPos.x,
    mapDef.startPos.z,
    mapDef.startPos.yaw,
    tireLift
  );
  return {
    x: mapDef.startPos.x,
    y: supportGround,
    z: mapDef.startPos.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: mapDef.startPos.yaw,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    pitch: 0,
    roll: 0,
    heave: 0,
    heaveVel: 0,
    groundClearance: 0,
    grounded: true,
    braking: false,
    boosting: false,
    isOnRoad: isPointOnRoad(mapDef.startPos.x, mapDef.startPos.z, mapDef.id),
    health: 100,
    fuel: 100,
    boost: 100,
    distanceDriven: 0,
    suspOffsets: [0, 0, 0, 0],
    impactIntensity: 0,
    lastImpactX: 0,
    lastImpactZ: 0,
    surfaceNormal: { x: 0, y: 1, z: 0 },
  };
}

/**
 * Safely recovers the vehicle if stuck, tilted, or wedged against an obstacle.
 * Resets velocity, snaps cleanly above valid clear ground (preferring nearest highway shoulder),
 * and clears suspension oscillation without restarting mission progress.
 */
export function recoverVehicle(
  state: VehiclePhysicsState,
  mapDef: WorldMapDef,
  colliders: ObstacleCollider[],
  tireRadiusScale = 1.0
): void {
  const tireLift = (tireRadiusScale - 1.0) * VEHICLE_SPEC.wheelRadius;
  // Find nearest valid position, preferring the main highway lane if close or colliding
  let tx = state.x;
  let tz = state.z;

  let blocked = false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (Math.hypot(tx - c.x, tz - c.z) < VEHICLE_SPEC.collisionRadius + c.radius + 1.4) {
      blocked = true;
      break;
    }
  }
  if (blocked || Math.hypot(tx, tz) > mapDef.playableRadius - 12) {
    tz = Math.max(-240, Math.min(220, tz));
    tx = highwayCenterX(tz, mapDef.id);
    // Double-check clear of obstacles along road
    for (let attempt = 0; attempt < 6; attempt++) {
      let hit = false;
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (Math.hypot(tx - c.x, tz - c.z) < VEHICLE_SPEC.collisionRadius + c.radius + 1.5) {
          hit = true;
          break;
        }
      }
      if (!hit) break;
      tz += 8;
      tx = highwayCenterX(tz, mapDef.id);
    }
  }

  const { supportGround } = computeWheelSupportGround(tx, tz, state.yaw, tireLift);
  state.x = tx;
  state.z = tz;
  state.y = supportGround + 0.35; // gentle 35cm drop onto suspension so physics seats naturally
  state.vx = 0;
  state.vy = 0;
  state.vz = 0;
  state.forwardSpeed = 0;
  state.lateralSpeed = 0;
  state.steerAngle = 0;
  state.pitch = 0;
  state.roll = 0;
  state.heave = 0;
  state.heaveVel = 0;
  state.grounded = false;
  state.braking = false;
  state.boosting = false;
  state.suspOffsets = [0, 0, 0, 0];
  state.impactIntensity = 0;
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: InputState,
  colliders: ObstacleCollider[],
  stats: LoadoutStats,
  character: CharacterDef,
  mapDef: WorldMapDef,
  dt: number
): void {
  state.impactIntensity = 0;
  const tireLift = (stats.tireRadiusScale - 1.0) * VEHICLE_SPEC.wheelRadius;

  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const fx = sinY;
  const fz = cosY;
  const rx = -cosY;
  const rz = sinY;

  let vForward = state.vx * fx + state.vz * fz;
  let vLateral = state.vx * rx + state.vz * rz;

  const onRoad = isPointOnRoad(state.x, state.z, mapDef.id);
  state.isOnRoad = onRoad;

  const hasFuel = state.fuel > 0.05;
  const wantsThrottle = input.throttle > 0.01 && hasFuel;
  const wantsBrake = input.brake > 0.01;
  const canBoost = input.boost && state.boost > 2 && hasFuel && wantsThrottle && vForward > 3;

  state.boosting = canBoost;

  // Smooth speed-sensitive steering
  const steerInput = input.steerLeft - input.steerRight;
  const speedRatio = Math.min(1, Math.abs(vForward) / 30);
  const maxSteerAtSpeed = VEHICLE_SPEC.steerMaxAngle * (1 - speedRatio * 0.48);
  const targetSteer = steerInput * maxSteerAtSpeed;
  state.steerAngle +=
    (targetSteer - state.steerAngle) * Math.min(1, VEHICLE_SPEC.steerSpeed * 2.15 * dt);

  state.braking = false;
  let accelCmd = 0;

  if (state.grounded) {
    if (wantsThrottle) {
      if (vForward < -1.0) {
        accelCmd = VEHICLE_SPEC.brakeDecel;
        state.braking = true;
      } else {
        accelCmd =
          (canBoost ? VEHICLE_SPEC.boostAcceleration : VEHICLE_SPEC.acceleration) *
          stats.accelMul *
          input.throttle;
        if (!onRoad && !canBoost) {
          accelCmd *= Math.min(1.04, 0.9 * stats.sandGripMul);
        }
      }
    } else if (wantsBrake) {
      if (vForward > 0.8) {
        accelCmd = -VEHICLE_SPEC.brakeDecel * input.brake;
        state.braking = true;
      } else if (hasFuel) {
        accelCmd = -13.0 * input.brake;
      }
    }

    vForward += accelCmd * dt;

    const drag = onRoad ? VEHICLE_SPEC.coastDragRoad : VEHICLE_SPEC.coastDragSand;
    if (!wantsThrottle && !wantsBrake) {
      vForward *= Math.exp(-drag * 2.0 * dt);
    } else {
      vForward *= Math.exp(-drag * 0.24 * dt);
    }

    groundNormalAt(state.x, state.z, _nTmp);
    state.surfaceNormal.x = _nTmp.x;
    state.surfaceNormal.y = _nTmp.y;
    state.surfaceNormal.z = _nTmp.z;
    const slopeAlongForward = -(_nTmp.x * fx + _nTmp.z * fz);
    vForward += slopeAlongForward * 9.5 * dt;

    const maxFwd =
      (canBoost
        ? VEHICLE_SPEC.boostMaxSpeed
        : onRoad
        ? VEHICLE_SPEC.maxSpeed * 1.07
        : VEHICLE_SPEC.maxSpeed) * stats.topSpeedMul;
    vForward = Math.max(-VEHICLE_SPEC.reverseMaxSpeed, Math.min(maxFwd, vForward));

    const dirSign = vForward >= -0.05 ? 1 : -1;
    const turnStrength = Math.min(1, Math.abs(vForward) / 4.2);
    const gripFactor = onRoad ? stats.roadGripMul : stats.sandGripMul;
    const yawRate =
      ((state.steerAngle * 2.38 * turnStrength * dirSign) / (1 + Math.abs(vForward) * 0.019)) *
      (0.92 + gripFactor * 0.08);
    state.yaw += yawRate * dt;

    const grip = onRoad ? 8.6 * stats.roadGripMul : 5.4 * stats.sandGripMul;
    vLateral *= Math.exp(-grip * dt);
  } else {
    vForward *= Math.exp(-0.08 * dt);
    vLateral *= Math.exp(-0.08 * dt);
  }

  const nSin = Math.sin(state.yaw);
  const nCos = Math.cos(state.yaw);
  state.vx = nSin * vForward - nCos * vLateral;
  state.vz = nCos * vForward + nSin * vLateral;
  state.forwardSpeed = vForward;
  state.lateralSpeed = vLateral;

  const prevX = state.x;
  const prevZ = state.z;

  // Sub-step horizontal motion & obstacle collision so high-speed boost cannot tunnel through rocks/walls
  const speedHoriz = Math.hypot(state.vx, state.vz);
  const stepDist = speedHoriz * dt;
  const moveSubSteps = stepDist > 0.75 ? Math.min(3, Math.ceil(stepDist / 0.65)) : 1;
  const subDt = dt / moveSubSteps;
  const vehRad = VEHICLE_SPEC.collisionRadius;

  for (let sub = 0; sub < moveSubSteps; sub++) {
    state.x += state.vx * subDt;
    state.z += state.vz * subDt;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const dx = state.x - c.x;
      const dz = state.z - c.z;
      const minDist = vehRad + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        state.x += nx * (overlap + 0.04);
        state.z += nz * (overlap + 0.04);

        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          const impactSpeed = -vn;
          state.vx -= 1.35 * vn * nx;
          state.vz -= 1.35 * vn * nz;
          state.vx *= 0.74;
          state.vz *= 0.74;
          state.forwardSpeed = state.vx * nSin + state.vz * nCos;

          if (impactSpeed > 4.2) {
            const dmg =
              Math.min(28, (impactSpeed - 3.0) * 1.4) *
              stats.damageTakenMul *
              character.damageTakenMul;
            state.health = Math.max(0, state.health - dmg);
            state.impactIntensity = Math.max(state.impactIntensity, Math.min(1, impactSpeed / 26));
            state.lastImpactX = c.x + nx * c.radius;
            state.lastImpactZ = c.z + nz * c.radius;
          }
        }
      }
    }
  }

  // Coastal water boundary keeps cars from driving endlessly into deep ocean
  if (mapDef.atmosphere.hasOcean && state.x < -88) {
    state.x = -88;
    if (state.vx < 0) state.vx *= -0.35;
    state.forwardSpeed = state.vx * nSin + state.vz * nCos;
  }

  // Outer terrain boundary containment
  const radial = Math.hypot(state.x, state.z);
  const maxR = mapDef.playableRadius - 6;
  if (radial > maxR) {
    const nx = state.x / radial;
    const nz = state.z / radial;
    state.x = nx * maxR;
    state.z = nz * maxR;
    const vn = state.vx * nx + state.vz * nz;
    if (vn > 0) {
      state.vx -= 1.25 * vn * nx;
      state.vz -= 1.25 * vn * nz;
      state.forwardSpeed = state.vx * nSin + state.vz * nCos;
    }
  }

  state.distanceDriven += Math.hypot(state.x - prevX, state.z - prevZ);

  // Fuel & Boost resources with character perks
  if (hasFuel) {
    const absSpd = Math.abs(vForward);
    let drain = VEHICLE_SPEC.fuelDrainIdle;
    if (canBoost) {
      drain = VEHICLE_SPEC.fuelDrainBoost;
    } else if (wantsThrottle || absSpd > 2) {
      drain = VEHICLE_SPEC.fuelDrainDrive * (0.45 + 0.55 * (absSpd / VEHICLE_SPEC.maxSpeed));
    }
    state.fuel = Math.max(0, state.fuel - drain * stats.fuelDrainMul * character.fuelDrainMul * dt);
  }

  if (canBoost) {
    state.boost = Math.max(0, state.boost - VEHICLE_SPEC.boostDrainRate * dt);
  } else {
    state.boost = Math.min(100, state.boost + VEHICLE_SPEC.boostRegenRate * character.boostRegenMul * dt);
  }

  // --- Bulletproof Wheel-Contact Heightfield Ground Solver ---
  const { supportGround } = computeWheelSupportGround(state.x, state.z, state.yaw, tireLift);
  const gravity = 25.5;

  if (state.y > supportGround + 0.28 || state.vy > 0.65) {
    state.grounded = false;
    state.vy -= gravity * dt;
    state.y += state.vy * dt;
    if (state.y <= supportGround) {
      const landImpact = Math.abs(state.vy);
      state.y = supportGround;
      state.vy = 0;
      state.grounded = true;
      state.heaveVel -= Math.min(1.9, landImpact * 0.14);
      if (landImpact > 7) {
        state.impactIntensity = Math.max(state.impactIntensity, Math.min(0.5, landImpact / 20));
      }
    }
  } else {
    const groundSlopeVel = (supportGround - state.y) / Math.max(dt, 0.008);
    if (groundSlopeVel < -5.8 && Math.abs(vForward) > 22) {
      // Natural launch over steep dune crests without bouncing uncontrollably
      state.vy = Math.max(state.vy, Math.min(4.8, groundSlopeVel * 0.1));
      state.grounded = false;
    } else {
      state.y = supportGround;
      state.vy = 0;
      state.grounded = true;
    }
  }

  // Hard anti-penetration floor guarantee
  if (state.y < supportGround) {
    state.y = supportGround;
    if (state.vy < 0) state.vy = 0;
  }

  state.groundClearance = Math.max(0, state.y - supportGround);

  // Critically damped heavy suspension heave
  const springK = 62;
  const dampC = 13.5;
  const heaveAccel = -state.heave * springK - state.heaveVel * dampC;
  state.heaveVel += heaveAccel * dt;
  // Prevent bottom-out penetration into terrain when landing hard
  state.heave = Math.max(-0.08, Math.min(0.18, state.heave + state.heaveVel * dt));

  // Individual wheel suspension travel tracking exact triangle surface beneath each tire
  for (let i = 0; i < 4; i++) {
    const exactWheelDiff = _wHeights[i] + tireLift - state.y;
    const rawOffset = state.grounded
      ? Math.max(Math.min(-0.14, exactWheelDiff), Math.min(0.34, exactWheelDiff))
      : -0.14;
    state.suspOffsets[i] += (rawOffset - state.suspOffsets[i]) * Math.min(1, 22 * dt);
  }

  // Exact pitch & roll signs matching Three.js right-handed axes (+Z forward, +X left):
  //   pitch < 0 raises +Z nose;  roll > 0 raises +X side
  const frontAvg = (_wHeights[0] + _wHeights[1]) * 0.5;
  const rearAvg = (_wHeights[2] + _wHeights[3]) * 0.5;
  const negXAvg = (_wHeights[0] + _wHeights[2]) * 0.5; // Right side (-X local)
  const posXAvg = (_wHeights[1] + _wHeights[3]) * 0.5; // Left side (+X local)

  const terrainPitch = Math.max(
    -0.38,
    Math.min(0.38, -Math.atan2(frontAvg - rearAvg, VEHICLE_SPEC.wheelBase))
  );
  const terrainRoll = Math.max(
    -0.3,
    Math.min(0.3, Math.atan2(posXAvg - negXAvg, VEHICLE_SPEC.trackWidth))
  );

  const accelPitch = (canBoost ? -0.042 : wantsThrottle ? -0.02 : 0) + (state.braking ? 0.038 : 0);
  // Subtle outward body roll on sharp turns (+steerInput turns left toward +X, rolling weight to -X right side -> roll < 0)
  const turnRoll = -steerInput * Math.min(1, Math.abs(vForward) / 24) * 0.04;

  const targetPitch = state.grounded ? terrainPitch + accelPitch : -0.1;
  const targetRoll = state.grounded ? terrainRoll + turnRoll : 0;

  state.pitch += (targetPitch - state.pitch) * Math.min(1, 11.0 * dt);
  state.roll += (targetRoll - state.roll) * Math.min(1, 11.0 * dt);

  state.wheelSpin += (vForward / (VEHICLE_SPEC.wheelRadius * stats.tireRadiusScale)) * dt;
}
