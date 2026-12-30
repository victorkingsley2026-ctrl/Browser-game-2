import JoltFactory from 'jolt-physics/wasm';
import type JoltTypes from 'jolt-physics/wasm';
import { VEHICLE_SPEC } from './constants';
import type { VehiclePhysicsState } from './physics';
import {
  drivableSurfaceHeightAt,
  groundNormalAt,
  highwayCenterX,
  isPointOnRoad,
  type TerrainHeightfield,
} from './terrainMath';
import type {
  CharacterDef,
  InputState,
  LoadoutStats,
  ObstacleCollider,
  WorldMapDef,
} from './types';

// Single-authoritative JoltPhysics.js (WASM) wheeled vehicle simulation.
// Loads /wasm/jolt-physics.wasm.wasm directly via streaming instantiation (no COOP/COEP needed).
// Uses Jolt HeightFieldShape built from the exact same drivableSurfaceHeightAt() math as Three.js,
// plus static obstacle colliders and a 4-wheel WheeledVehicleController with real suspension.

const LAYER_NON_MOVING = 0;
const LAYER_MOVING = 1;
const NUM_OBJECT_LAYERS = 2;

export interface VehicleBoundsSpec {
  halfWidth: number;
  halfHeight: number;
  halfLength: number;
  wheelPositions: Array<[number, number, number]>; // [x, y_from_chassis_center, z]
  wheelRadius: number;
  wheelWidth: number;
  chassisCenterHeight: number; // height of rigid-body origin above tire bottoms at rest
}

export interface JoltVehicleWorld {
  step: (
    state: VehiclePhysicsState,
    input: InputState,
    stats: LoadoutStats,
    character: CharacterDef,
    mapDef: WorldMapDef,
    dt: number
  ) => void;
  resetVehicle: (
    state: VehiclePhysicsState,
    x: number,
    z: number,
    yaw: number,
    tireRadiusScale: number
  ) => void;
  recoverVehicle: (
    state: VehiclePhysicsState,
    mapDef: WorldMapDef,
    colliders: ObstacleCollider[],
    tireRadiusScale: number
  ) => void;
  setVehicleBounds: (bounds: VehicleBoundsSpec, massKg: number) => void;
  getCurrentGear: () => number;
  getEngineRPM: () => number;
  isReady: () => boolean;
  dispose: () => void;
}

let cachedJoltPromise: Promise<typeof JoltTypes | null> | null = null;

function getJoltModule(): Promise<typeof JoltTypes | null> {
  if (cachedJoltPromise) return cachedJoltPromise;
  cachedJoltPromise = (async () => {
    try {
      const Jolt = await JoltFactory({
        locateFile: (fileName: string) => `/wasm/${fileName}`,
      });
      return Jolt;
    } catch {
      return null;
    }
  })();
  return cachedJoltPromise;
}

function yawToQuat(Jolt: typeof JoltTypes, yaw: number): JoltTypes.Quat {
  const half = yaw * 0.5;
  return new Jolt.Quat(0, Math.sin(half), 0, Math.cos(half));
}

function quatToEulerYXZ(q: { x: number; y: number; z: number; w: number }): {
  yaw: number;
  pitch: number;
  roll: number;
} {
  // Exact conversion matching Three.js Euler('YXZ') where yaw = Ry, pitch = Rx, roll = Rz
  const sinr = 2 * (q.w * q.x - q.y * q.z);
  const clamped = Math.max(-1, Math.min(1, sinr));
  const pitch = Math.asin(clamped);

  const yaw = Math.atan2(
    2 * (q.y * q.w + q.x * q.z),
    1 - 2 * (q.x * q.x + q.y * q.y)
  );
  const roll = Math.atan2(
    2 * (q.z * q.w + q.x * q.y),
    1 - 2 * (q.x * q.x + q.z * q.z)
  );
  return { yaw, pitch, roll };
}

export async function createJoltVehicleWorld(
  heightfield: TerrainHeightfield,
  colliders: ObstacleCollider[],
  mapDef: WorldMapDef,
  initialBounds: VehicleBoundsSpec,
  initialMassKg = 1420
): Promise<JoltVehicleWorld | null> {
  const Jolt = await getJoltModule();
  if (!Jolt) return null;

  // --- Collision Layers & Filters ---
  const objectFilter = new Jolt.ObjectLayerPairFilterTable(NUM_OBJECT_LAYERS);
  objectFilter.EnableCollision(LAYER_NON_MOVING, LAYER_MOVING);
  objectFilter.EnableCollision(LAYER_MOVING, LAYER_MOVING);

  const BP_NON_MOVING = new Jolt.BroadPhaseLayer(0);
  const BP_MOVING = new Jolt.BroadPhaseLayer(1);
  const bpInterface = new Jolt.BroadPhaseLayerInterfaceTable(NUM_OBJECT_LAYERS, 2);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_NON_MOVING, BP_NON_MOVING);
  bpInterface.MapObjectToBroadPhaseLayer(LAYER_MOVING, BP_MOVING);

  const objVsBpFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
    bpInterface,
    2,
    objectFilter,
    NUM_OBJECT_LAYERS
  );

  const settings = new Jolt.JoltSettings();
  settings.mMaxBodies = 1024;
  settings.mMaxBodyPairs = 4096;
  settings.mMaxContactConstraints = 2048;
  settings.mBroadPhaseLayerInterface = bpInterface;
  settings.mObjectVsBroadPhaseLayerFilter = objVsBpFilter;
  settings.mObjectLayerPairFilter = objectFilter;

  const joltInterface = new Jolt.JoltInterface(settings);
  const physicsSystem = joltInterface.GetPhysicsSystem();
  const bodyInterface = physicsSystem.GetBodyInterface();
  physicsSystem.SetGravity(new Jolt.Vec3(0, -18.5, 0));

  const staticBodyIds: JoltTypes.BodyID[] = [];

  // --- 1. Exact Shared Terrain HeightFieldShape ---
  // Resample drivableSurfaceHeightAt onto 128x128 grid covering the playable terrain size
  const sampleCount = 128;
  const worldSize = Math.max(heightfield.size, 840);
  const halfSize = worldSize * 0.5;
  const cellStep = worldSize / (sampleCount - 1);

  const hfSettings = new Jolt.HeightFieldShapeSettings();
  hfSettings.mSampleCount = sampleCount;
  hfSettings.mBlockSize = 2;
  hfSettings.mOffset = new Jolt.Vec3(-halfSize, 0, -halfSize);
  hfSettings.mScale = new Jolt.Vec3(cellStep, 1.0, cellStep);

  const samples = hfSettings.mHeightSamples;
  samples.reserve(sampleCount * sampleCount);
  let minH = Infinity;
  let maxH = -Infinity;
  // Populate via ArrayFloat.push_back (16,384 floats takes <2ms on mobile and avoids FloatMemRef ptr mismatch)
  for (let iz = 0; iz < sampleCount; iz++) {
    const wz = -halfSize + iz * cellStep;
    for (let ix = 0; ix < sampleCount; ix++) {
      const wx = -halfSize + ix * cellStep;
      const h = drivableSurfaceHeightAt(wx, wz);
      samples.push_back(h);
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
  }
  hfSettings.mMinHeightValue = Math.min(minH - 2, -20);
  hfSettings.mMaxHeightValue = Math.max(maxH + 2, 40);

  const hfResult = hfSettings.Create();
  if (!hfResult.IsValid()) {
    Jolt.destroy(hfSettings);
    Jolt.destroy(joltInterface);
    return null;
  }
  const terrainShape = hfResult.Get();
  const terrainBodySettings = new Jolt.BodyCreationSettings(
    terrainShape,
    new Jolt.RVec3(0, 0, 0),
    Jolt.Quat.prototype.sIdentity(),
    Jolt.EMotionType_Static,
    LAYER_NON_MOVING
  );
  terrainBodySettings.mFriction = 0.88;
  terrainBodySettings.mRestitution = 0.05;
  const terrainBodyId = bodyInterface.CreateAndAddBody(
    terrainBodySettings,
    Jolt.EActivation_DontActivate
  );
  staticBodyIds.push(terrainBodyId);
  Jolt.destroy(terrainBodySettings);
  Jolt.destroy(hfSettings);

  // --- 2. Static World Obstacle Colliders (Rocks, Buildings, Walls, Trucks, Pillars) ---
  for (let i = 0; i < colliders.length && i < 360; i++) {
    const c = colliders[i];
    const baseH = drivableSurfaceHeightAt(c.x, c.z);
    const halfH = Math.max(0.8, (c.height || 3.5) * 0.5);
    const cylShape = new Jolt.CylinderShapeSettings(halfH, Math.max(0.35, c.radius)).Create();
    if (!cylShape.IsValid()) continue;
    const bSet = new Jolt.BodyCreationSettings(
      cylShape.Get(),
      new Jolt.RVec3(c.x, baseH + halfH, c.z),
      Jolt.Quat.prototype.sIdentity(),
      Jolt.EMotionType_Static,
      LAYER_NON_MOVING
    );
    bSet.mFriction = 0.55;
    bSet.mRestitution = 0.12;
    const bid = bodyInterface.CreateAndAddBody(bSet, Jolt.EActivation_DontActivate);
    staticBodyIds.push(bid);
    Jolt.destroy(bSet);
  }

  // --- 3. Dynamic Wheeled Vehicle Body & Real Jolt VehicleConstraint ---
  let currentBounds = { ...initialBounds };
  let currentMassKg = initialMassKg;
  let vehicleBody: JoltTypes.Body | null = null;
  let vehicleConstraint: JoltTypes.VehicleConstraint | null = null;
  let vehicleStepListener: JoltTypes.VehicleConstraintStepListener | null = null;
  let vehicleController: JoltTypes.WheeledVehicleController | null = null;

  const buildVehicle = (
    x: number,
    z: number,
    yaw: number,
    bounds: VehicleBoundsSpec,
    massKg: number
  ) => {
    if (vehicleStepListener) {
      physicsSystem.RemoveStepListener(vehicleStepListener);
      Jolt.destroy(vehicleStepListener);
      vehicleStepListener = null;
    }
    if (vehicleConstraint) {
      physicsSystem.RemoveConstraint(vehicleConstraint);
      vehicleConstraint = null;
      vehicleController = null;
    }
    if (vehicleBody) {
      const id = vehicleBody.GetID();
      bodyInterface.RemoveBody(id);
      bodyInterface.DestroyBody(id);
      vehicleBody = null;
    }

    const baseGround = drivableSurfaceHeightAt(x, z);
    const startY = baseGround + bounds.chassisCenterHeight + 0.18;

    // Build rigid chassis shape directly via BoxShape + OffsetCenterOfMassShape
    // (avoids ShapeSettings double-free in Emscripten Jolt bindings).
    const boxHalfExtents = new Jolt.Vec3(bounds.halfWidth, bounds.halfHeight, bounds.halfLength);
    const boxShape = new Jolt.BoxShape(boxHalfExtents, 0.08);
    const comOffset = new Jolt.Vec3(0, -bounds.halfHeight * 0.62, 0);
    // Lower CoM slightly so high-speed dune cornering feels planted like a real tactical rig
    const comShape = new Jolt.OffsetCenterOfMassShape(boxShape, comOffset);
    Jolt.destroy(boxHalfExtents);
    Jolt.destroy(comOffset);

    const startPos = new Jolt.RVec3(x, startY, z);
    const startRot = yawToQuat(Jolt, yaw);
    const carSettings = new Jolt.BodyCreationSettings(
      comShape,
      startPos,
      startRot,
      Jolt.EMotionType_Dynamic,
      LAYER_MOVING
    );
    Jolt.destroy(startPos);
    Jolt.destroy(startRot);
    carSettings.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia;
    carSettings.mMassPropertiesOverride.mMass = Math.max(850, massKg);
    carSettings.mLinearDamping = 0.06;
    carSettings.mAngularDamping = 0.35;
    carSettings.mFriction = 0.6;
    carSettings.mRestitution = 0.08;
    carSettings.mAllowSleeping = false;

    vehicleBody = bodyInterface.CreateBody(carSettings);
    bodyInterface.AddBody(vehicleBody.GetID(), Jolt.EActivation_Activate);
    Jolt.destroy(carSettings);

    // Vehicle Constraint (+Z forward, +Y up)
    const vcSettings = new Jolt.VehicleConstraintSettings();
    vcSettings.mUp = new Jolt.Vec3(0, 1, 0);
    vcSettings.mForward = new Jolt.Vec3(0, 0, 1);
    vcSettings.mMaxPitchRollAngle = (55 * Math.PI) / 180;

    const wheelArray = new Jolt.ArrayWheelSettings();
    for (let i = 0; i < 4; i++) {
      const [wx, wy, wz] = bounds.wheelPositions[i];
      const isFront = wz > 0;
      const ws = new Jolt.WheelSettingsWV();
      ws.mPosition = new Jolt.Vec3(wx, wy, wz);
      ws.mSuspensionDirection = new Jolt.Vec3(0, -1, 0);
      ws.mSteeringAxis = new Jolt.Vec3(0, 1, 0);
      ws.mWheelUp = new Jolt.Vec3(0, 1, 0);
      ws.mWheelForward = new Jolt.Vec3(0, 0, 1);
      ws.mSuspensionMinLength = 0.08;
      ws.mSuspensionMaxLength = 0.48;
      ws.mSuspensionSpring.mMode = Jolt.ESpringMode_FrequencyAndDamping;
      ws.mSuspensionSpring.mFrequency = 2.05;
      ws.mSuspensionSpring.mDamping = 0.72;
      ws.mRadius = bounds.wheelRadius;
      ws.mWidth = bounds.wheelWidth;
      ws.mMaxSteerAngle = isFront ? VEHICLE_SPEC.steerMaxAngle : 0;
      ws.mMaxBrakeTorque = 2400;
      ws.mMaxHandBrakeTorque = isFront ? 0 : 4200;
      ws.mInertia = 0.9;
      ws.mAngularDamping = 0.2;
      wheelArray.push_back(ws);
    }
    vcSettings.mWheels = wheelArray;

    // Front & rear anti-roll bars keep chassis stable across dunes & curbs
    const bars = new Jolt.ArrayVehicleAntiRollBar();
    const frontBar = new Jolt.VehicleAntiRollBar();
    frontBar.mLeftWheel = 0;
    frontBar.mRightWheel = 1;
    frontBar.mStiffness = 2200;
    bars.push_back(frontBar);
    const rearBar = new Jolt.VehicleAntiRollBar();
    rearBar.mLeftWheel = 2;
    rearBar.mRightWheel = 3;
    rearBar.mStiffness = 2200;
    bars.push_back(rearBar);
    vcSettings.mAntiRollBars = bars;

    // Wheeled Vehicle Controller (AWD off-road torque & automatic 5-speed transmission)
    const ctrlSettings = new Jolt.WheeledVehicleControllerSettings();
    ctrlSettings.mEngine.mMaxTorque = 680;
    ctrlSettings.mEngine.mMinRPM = 1100;
    ctrlSettings.mEngine.mMaxRPM = 6800;
    ctrlSettings.mEngine.mInertia = 0.55;
    ctrlSettings.mTransmission.mMode = Jolt.ETransmissionMode_Auto;
    ctrlSettings.mTransmission.mShiftUpRPM = 5200;
    ctrlSettings.mTransmission.mShiftDownRPM = 2200;
    ctrlSettings.mTransmission.mSwitchTime = 0.14;
    ctrlSettings.mTransmission.mClutchStrength = 12;

    const diffs = new Jolt.ArrayVehicleDifferentialSettings();
    const frontDiff = new Jolt.VehicleDifferentialSettings();
    frontDiff.mLeftWheel = 0;
    frontDiff.mRightWheel = 1;
    frontDiff.mDifferentialRatio = 3.42;
    frontDiff.mEngineTorqueRatio = 0.45;
    diffs.push_back(frontDiff);

    const rearDiff = new Jolt.VehicleDifferentialSettings();
    rearDiff.mLeftWheel = 2;
    rearDiff.mRightWheel = 3;
    rearDiff.mDifferentialRatio = 3.42;
    rearDiff.mEngineTorqueRatio = 0.55;
    diffs.push_back(rearDiff);
    ctrlSettings.mDifferentials = diffs;

    vcSettings.mController = ctrlSettings;

    vehicleConstraint = new Jolt.VehicleConstraint(vehicleBody, vcSettings);
    // Fresh tester per constraint: VehicleConstraint holds RefConst<VehicleCollisionTester>
    // and frees it automatically when the constraint is removed.
    const testerUp = new Jolt.Vec3(0, 1, 0);
    const wheelTester = new Jolt.VehicleCollisionTesterRay(LAYER_MOVING, testerUp, 1.05);
    Jolt.destroy(testerUp);
    vehicleConstraint.SetVehicleCollisionTester(wheelTester);
    physicsSystem.AddConstraint(vehicleConstraint);
    vehicleStepListener = new Jolt.VehicleConstraintStepListener(vehicleConstraint);
    physicsSystem.AddStepListener(vehicleStepListener);
    vehicleController = Jolt.castObject(
      vehicleConstraint.GetController(),
      Jolt.WheeledVehicleController
    );
  };

  buildVehicle(
    mapDef.startPos.x,
    mapDef.startPos.z,
    mapDef.startPos.yaw,
    currentBounds,
    currentMassKg
  );

  // Pre-allocated scratch helpers (zero per-frame JS/WASM heap allocations)
  const _nTmp = { x: 0, y: 1, z: 0 };
  const _forceVec = new Jolt.Vec3(0, 0, 0);
  const _zeroVec = new Jolt.Vec3(0, 0, 0);
  const _rPosTmp = new Jolt.RVec3(0, 0, 0);
  const _quatTmp = new Jolt.Quat(0, 0, 0, 1);
  let prevSpeedMag = 0;
  let smoothSteer = 0;
  let disposed = false;

  const resetVehicle = (
    state: VehiclePhysicsState,
    x: number,
    z: number,
    yaw: number,
    tireRadiusScale: number
  ) => {
    if (disposed || !vehicleBody) return;
    const g = drivableSurfaceHeightAt(x, z);
    const tireLift = (tireRadiusScale - 1.0) * VEHICLE_SPEC.wheelRadius;
    const bodyY = g + currentBounds.chassisCenterHeight + tireLift + 0.14;
    const id = vehicleBody.GetID();
    const halfYaw = yaw * 0.5;
    _rPosTmp.Set(x, bodyY, z);
    _quatTmp.Set(0, Math.sin(halfYaw), 0, Math.cos(halfYaw));
    bodyInterface.SetPositionAndRotation(
      id,
      _rPosTmp,
      _quatTmp,
      Jolt.EActivation_Activate
    );
    bodyInterface.SetLinearAndAngularVelocity(id, _zeroVec, _zeroVec);
    if (vehicleController) {
      vehicleController.SetDriverInput(0, 0, 0, 0);
      vehicleController.GetTransmission().Set(1, 0);
    }
    state.x = x;
    state.y = g + tireLift;
    state.z = z;
    state.vx = 0;
    state.vy = 0;
    state.vz = 0;
    state.yaw = yaw;
    state.forwardSpeed = 0;
    state.lateralSpeed = 0;
    state.pitch = 0;
    state.roll = 0;
    state.heave = 0;
    state.heaveVel = 0;
    state.grounded = true;
    state.suspOffsets = [0, 0, 0, 0];
    prevSpeedMag = 0;
  };

  return {
    isReady: () => !disposed && vehicleBody !== null && vehicleConstraint !== null,
    getCurrentGear: () =>
      vehicleController ? vehicleController.GetTransmission().GetCurrentGear() : 1,
    getEngineRPM: () =>
      vehicleController ? vehicleController.GetEngine().GetCurrentRPM() : 1100,

    setVehicleBounds(bounds, massKg) {
      if (disposed) return;
      currentBounds = { ...bounds };
      currentMassKg = massKg;
      if (vehicleBody) {
        const p = vehicleBody.GetPosition();
        const r = vehicleBody.GetRotation();
        const eul = quatToEulerYXZ({
          x: r.GetX(),
          y: r.GetY(),
          z: r.GetZ(),
          w: r.GetW(),
        });
        buildVehicle(p.GetX(), p.GetZ(), eul.yaw, currentBounds, currentMassKg);
      }
    },

    resetVehicle,

    recoverVehicle(state, mDef, cols, tireRadiusScale) {
      let tx = state.x;
      let tz = state.z;
      let blocked = Math.hypot(tx, tz) > mDef.playableRadius - 12;
      if (!blocked) {
        for (let i = 0; i < cols.length; i++) {
          const c = cols[i];
          if (Math.hypot(tx - c.x, tz - c.z) < VEHICLE_SPEC.collisionRadius + c.radius + 1.4) {
            blocked = true;
            break;
          }
        }
      }
      if (blocked) {
        tz = Math.max(-240, Math.min(220, tz));
        tx = highwayCenterX(tz, mDef.id);
      }
      resetVehicle(state, tx, tz, state.yaw, tireRadiusScale);
      state.impactIntensity = 0;
    },

    step(state, input, stats, character, mDef, dt) {
      if (disposed || !vehicleBody || !vehicleConstraint || !vehicleController) return;

      state.impactIntensity = Math.max(0, state.impactIntensity - dt * 4);

      const hasFuel = state.fuel > 0;
      const onRoad = isPointOnRoad(state.x, state.z, mDef.id);
      state.isOnRoad = onRoad;

      // Forward direction from body quaternion
      const rot = vehicleBody.GetRotation();
      const qx = rot.GetX();
      const qy = rot.GetY();
      const qz = rot.GetZ();
      const qw = rot.GetW();
      const eul = quatToEulerYXZ({ x: qx, y: qy, z: qz, w: qw });

      // World forward vector (+Z rotated by q)
      const fwdX = 2 * (qx * qz + qw * qy);
      const fwdY = 2 * (qy * qz - qw * qx);
      const fwdZ = 1 - 2 * (qx * qx + qy * qy);
      // World right vector (+X rotated by q)
      const rightX = 1 - 2 * (qy * qy + qz * qz);
      const rightZ = 2 * (qx * qz - qw * qy);

      const linVel = vehicleBody.GetLinearVelocity();
      const vx = linVel.GetX();
      const vy = linVel.GetY();
      const vz = linVel.GetZ();
      const vForward = vx * fwdX + vy * fwdY + vz * fwdZ;
      const vLateral = vx * rightX + vz * rightZ;

      const wantsThrottle = input.throttle > 0.05;
      const wantsBrakeOrRev = input.brake > 0.05;
      const steerRaw = input.steerRight - input.steerLeft; // Jolt: +right steers right
      smoothSteer += (steerRaw - smoothSteer) * Math.min(1, 9.5 * dt);

      const canBoost =
        Boolean(input.boost && hasFuel && state.boost > 2 && wantsThrottle && vForward > -0.5);
      state.boosting = canBoost;

      let forwardInput = 0;
      let brakeInput = 0;
      let handBrake = 0;

      if (hasFuel) {
        if (wantsThrottle) {
          forwardInput = Math.min(1, input.throttle * stats.accelMul);
        } else if (wantsBrakeOrRev) {
          if (vForward > 2.2) {
            brakeInput = input.brake;
          } else {
            forwardInput = -input.brake * 0.85;
          }
        }
      } else {
        brakeInput = wantsBrakeOrRev ? input.brake : 0.06;
      }

      state.braking = brakeInput > 0.1;
      vehicleController.SetDriverInput(forwardInput, smoothSteer, brakeInput, handBrake);

      // Apply forward boost impulse directly inside Jolt physics solver
      const topCap =
        (canBoost ? VEHICLE_SPEC.boostMaxSpeed * (0.94 + stats.nitroPowerMul * 0.14) : VEHICLE_SPEC.maxSpeed) *
        stats.topSpeedMul;
      if (canBoost && vForward < topCap) {
        const boostForce = currentMassKg * 14.5 * stats.nitroPowerMul;
        _forceVec.Set(fwdX * boostForce, 0, fwdZ * boostForce);
        bodyInterface.AddForce(
          vehicleBody.GetID(),
          _forceVec,
          Jolt.EActivation_Activate
        );
      }

      // Soft speed limiter & playable boundary wall pushback
      const curPos = vehicleBody.GetPosition();
      const px = curPos.GetX();
      const pz = curPos.GetZ();
      const distFromOrigin = Math.hypot(px, pz);
      if (distFromOrigin > mDef.playableRadius - 4) {
        const nx = px / distFromOrigin;
        const nz = pz / distFromOrigin;
        _forceVec.Set(-nx * currentMassKg * 26, 0, -nz * currentMassKg * 26);
        bodyInterface.AddForce(
          vehicleBody.GetID(),
          _forceVec,
          Jolt.EActivation_Activate
        );
      }

      // Step the single authoritative Jolt Physics simulation
      const prevX = px;
      const prevZ = pz;
      joltInterface.Step(dt, 1);

      // Read authoritative post-step rigid body transform & velocity from Jolt
      const postPos = vehicleBody.GetPosition();
      const postRot = vehicleBody.GetRotation();
      const postVel = vehicleBody.GetLinearVelocity();
      const postEul = quatToEulerYXZ({
        x: postRot.GetX(),
        y: postRot.GetY(),
        z: postRot.GetZ(),
        w: postRot.GetW(),
      });

      const nPx = postPos.GetX();
      const nPy = postPos.GetY();
      const nPz = postPos.GetZ();
      const nVx = postVel.GetX();
      const nVy = postVel.GetY();
      const nVz = postVel.GetZ();

      const speedMag = Math.hypot(nVx, nVz);
      const speedDrop = prevSpeedMag - speedMag;
      prevSpeedMag = speedMag;
      if (speedDrop > 6.5) {
        const sev = Math.min(1, (speedDrop - 5) / 18);
        state.impactIntensity = Math.max(state.impactIntensity, sev);
        state.lastImpactX = nPx;
        state.lastImpactZ = nPz;
        const dmg = sev * 12 * stats.damageTakenMul * character.damageTakenMul;
        state.health = Math.max(0, state.health - dmg);
      }

      // Ground contact & anti-penetration floor derived from exact model bounds + terrain height
      let wheelsTouching = 0;
      let minWheelGroundDiff = 999;
      for (let i = 0; i < 4; i++) {
        const w = vehicleConstraint.GetWheel(i);
        if (w.HasContact()) wheelsTouching++;
        const suspLen = w.GetSuspensionLength();
        // Relative wheel offset from chassis rest bottom
        const restSusp = 0.28;
        state.suspOffsets[i] = Math.max(-0.18, Math.min(0.32, restSusp - suspLen));
      }

      const exactTerrainH = drivableSurfaceHeightAt(nPx, nPz);
      const tireLift = (stats.tireRadiusScale - 1.0) * VEHICLE_SPEC.wheelRadius;
      const bodyBottomWorldY = nPy - currentBounds.chassisCenterHeight;

      // Hard safety guard: never allow chassis bottom below terrain surface even on extreme hits
      if (bodyBottomWorldY < exactTerrainH + tireLift - 0.04) {
        const correctedY = exactTerrainH + tireLift + currentBounds.chassisCenterHeight;
        _rPosTmp.Set(nPx, correctedY, nPz);
        _quatTmp.Set(qx, qy, qz, qw);
        bodyInterface.SetPositionAndRotation(
          vehicleBody.GetID(),
          _rPosTmp,
          _quatTmp,
          Jolt.EActivation_Activate
        );
        state.y = exactTerrainH + tireLift;
      } else {
        state.y = bodyBottomWorldY;
      }

      minWheelGroundDiff = Math.max(0, state.y - (exactTerrainH + tireLift));
      state.x = nPx;
      state.z = nPz;
      state.vx = nVx;
      state.vy = nVy;
      state.vz = nVz;
      state.yaw = postEul.yaw;
      state.pitch = Math.max(-0.55, Math.min(0.55, postEul.pitch));
      state.roll = Math.max(-0.45, Math.min(0.45, postEul.roll));
      state.forwardSpeed = vForward;
      state.lateralSpeed = vLateral;
      state.steerAngle = -smoothSteer * VEHICLE_SPEC.steerMaxAngle;
      state.grounded = wheelsTouching >= 1 || minWheelGroundDiff < 0.24;
      state.groundClearance = minWheelGroundDiff;
      state.heave = 0; // Jolt rigid body handles true vertical chassis motion
      state.heaveVel = 0;

      const avgWheelOmega = vehicleConstraint.GetWheel(0).GetAngularVelocity();
      if (Math.abs(avgWheelOmega) > 0.05) {
        state.wheelSpin += avgWheelOmega * dt;
      } else {
        state.wheelSpin +=
          (vForward / (VEHICLE_SPEC.wheelRadius * stats.tireRadiusScale)) * dt;
      }

      groundNormalAt(nPx, nPz, _nTmp);
      state.surfaceNormal.x = _nTmp.x;
      state.surfaceNormal.y = _nTmp.y;
      state.surfaceNormal.z = _nTmp.z;
      state.distanceDriven += Math.hypot(nPx - prevX, nPz - prevZ);

      // Fuel & Boost drain
      if (hasFuel) {
        const absSpd = Math.abs(vForward);
        let drain = VEHICLE_SPEC.fuelDrainIdle;
        if (canBoost) drain = VEHICLE_SPEC.fuelDrainBoost;
        else if (wantsThrottle || absSpd > 2) {
          drain = VEHICLE_SPEC.fuelDrainDrive * (0.45 + 0.55 * (absSpd / VEHICLE_SPEC.maxSpeed));
        }
        state.fuel = Math.max(
          0,
          state.fuel - drain * stats.fuelDrainMul * character.fuelDrainMul * dt
        );
      }
      if (canBoost) {
        state.boost = Math.max(
          0,
          state.boost - VEHICLE_SPEC.boostDrainRate * stats.nitroDrainMul * dt
        );
      } else {
        state.boost = Math.min(
          100,
          state.boost +
            VEHICLE_SPEC.boostRegenRate * stats.nitroRegenMul * character.boostRegenMul * dt
        );
      }
      void eul;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      if (vehicleStepListener) {
        physicsSystem.RemoveStepListener(vehicleStepListener);
        Jolt.destroy(vehicleStepListener);
        vehicleStepListener = null;
      }
      if (vehicleConstraint) {
        physicsSystem.RemoveConstraint(vehicleConstraint);
        vehicleConstraint = null;
      }
      if (vehicleBody) {
        const id = vehicleBody.GetID();
        bodyInterface.RemoveBody(id);
        bodyInterface.DestroyBody(id);
        vehicleBody = null;
      }
      for (const bid of staticBodyIds) {
        bodyInterface.RemoveBody(bid);
        bodyInterface.DestroyBody(bid);
      }
      staticBodyIds.length = 0;
      Jolt.destroy(_forceVec);
      Jolt.destroy(_zeroVec);
      Jolt.destroy(_rPosTmp);
      Jolt.destroy(_quatTmp);
      Jolt.destroy(joltInterface);
    },
  };
}
