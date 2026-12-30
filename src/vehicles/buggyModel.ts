import * as THREE from 'three';
import type { ProceduralTextureSet } from '../assets/proceduralTextures';
import { DEFAULT_LOADOUT, PAINT_WEAR_OPTIONS } from '../game/constants';
import type { BuggyLoadout } from '../game/types';

export interface WheelAssembly {
  pivot: THREE.Group;
  spinGroup: THREE.Group;
  tireMesh: THREE.Mesh;
  rimMesh: THREE.Mesh;
  restPos: THREE.Vector3;
  isFront: boolean;
}

export interface BuggyRig {
  root: THREE.Group;
  chassis: THREE.Group;
  wheels: WheelAssembly[];
  steeringWheel: THREE.Group;
  shadowPlane: THREE.Mesh;
  brakeLightMat: THREE.MeshStandardMaterial;
  boostFlameLeft: THREE.Mesh;
  boostFlameRight: THREE.Mesh;
  applyLoadout: (loadout: BuggyLoadout) => void;
  updateVisuals: (params: {
    steerAngle: number;
    wheelSpin: number;
    suspOffsets: [number, number, number, number];
    pitch: number;
    roll: number;
    heave: number;
    braking: boolean;
    boosting: boolean;
    groundClearance: number;
    elapsed: number;
  }) => void;
  dispose: () => void;
}

function buildRoundedTireGeometry(): THREE.BufferGeometry {
  // Lathe profile for a realistic rounded-shoulder off-road tire sidewall & tread crown
  const halfW = 0.24;
  const rInner = 0.29;
  const rOuter = 0.54;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rInner, -halfW * 0.78),
    new THREE.Vector2(rInner + 0.08, -halfW),
    new THREE.Vector2(rOuter - 0.06, -halfW),
    new THREE.Vector2(rOuter, -halfW * 0.76),
    new THREE.Vector2(rOuter, halfW * 0.76),
    new THREE.Vector2(rOuter - 0.06, halfW),
    new THREE.Vector2(rInner + 0.08, halfW),
    new THREE.Vector2(rInner, halfW * 0.78),
    new THREE.Vector2(rInner, -halfW * 0.78),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  // Rotate so wheel rolling axis is local X
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createBuggyModel(textures: ProceduralTextureSet): BuggyRig {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const gTrack = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const mTrack = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  // Physically based automotive materials
  const bodyPaintMat = mTrack(
    new THREE.MeshPhysicalMaterial({
      map: textures.buggyPlate,
      color: '#b8875a',
      roughness: 0.44,
      metalness: 0.54,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
    })
  );
  const accentMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#282522',
      roughness: 0.45,
      metalness: 0.74,
    })
  );
  const darkSteelMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#212224',
      roughness: 0.52,
      metalness: 0.82,
    })
  );
  const matteTrimMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#2a2a2a',
      roughness: 0.86,
      metalness: 0.08,
    })
  );
  const armorPlateMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#3a3b3d',
      roughness: 0.58,
      metalness: 0.78,
    })
  );
  const bareMetalMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#b8b4ae',
      roughness: 0.22,
      metalness: 0.94,
    })
  );
  const caliperMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.34,
      metalness: 0.55,
    })
  );
  const coilSpringMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#d97706',
      roughness: 0.35,
      metalness: 0.48,
    })
  );
  const tireMat = mTrack(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread,
      color: '#202020',
      roughness: 0.93,
      metalness: 0.03,
    })
  );
  const rimMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#46474a',
      roughness: 0.26,
      metalness: 0.9,
    })
  );
  const glassMat = mTrack(
    new THREE.MeshPhysicalMaterial({
      color: '#1b2c38',
      roughness: 0.08,
      metalness: 0.14,
      transparent: true,
      opacity: 0.42,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    })
  );
  const interiorMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#242322',
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const gaugeMat = mTrack(
    new THREE.MeshBasicMaterial({
      map: textures.dashboardGauges,
    })
  );
  const drlMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#f0f4ff',
      emissiveIntensity: 1.25,
      roughness: 0.15,
      metalness: 0.1,
    })
  );
  const headlightMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#fff8e6',
      emissive: '#ffe9b8',
      emissiveIntensity: 1.4,
      roughness: 0.12,
      metalness: 0.2,
    })
  );
  const brakeLightMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#b91c1c',
      emissiveIntensity: 0.65,
      roughness: 0.18,
      metalness: 0.15,
    })
  );
  const flameMat = mTrack(
    new THREE.MeshBasicMaterial({
      color: '#ff962e',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const spareRedMat = mTrack(
    new THREE.MeshStandardMaterial({
      color: '#9e2a20',
      roughness: 0.44,
      metalness: 0.32,
    })
  );

  // --- 1. Sculpted Sleek Off-Road Bodywork (Curved Trophy-Truck Silhouette) ---
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-2.14, 0.46);
  bodyShape.lineTo(1.94, 0.44);
  bodyShape.quadraticCurveTo(2.3, 0.52, 2.28, 0.78);
  bodyShape.quadraticCurveTo(2.14, 1.04, 1.56, 1.08);
  bodyShape.lineTo(0.84, 1.12);
  bodyShape.quadraticCurveTo(0.55, 1.1, 0.42, 0.88);
  bodyShape.lineTo(-0.88, 0.88);
  bodyShape.quadraticCurveTo(-1.05, 1.16, -1.26, 1.24);
  bodyShape.lineTo(-1.92, 1.18);
  bodyShape.quadraticCurveTo(-2.22, 1.1, -2.14, 0.46);
  bodyShape.closePath();

  const bodyGeo = gTrack(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.54,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.06,
      bevelSegments: 3,
      curveSegments: 12,
    })
  );
  bodyGeo.center();
  bodyGeo.rotateY(-Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyPaintMat);
  bodyMesh.position.set(0, 0.81, 0.04);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassis.add(bodyMesh);

  // Lower rocker skid frame & sculpted front grille
  const underFrame = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.56, 0.2, 3.92)), darkSteelMat);
  underFrame.position.set(0, 0.44, 0.0);
  underFrame.castShadow = true;
  chassis.add(underFrame);

  const skidPlate = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.32, 0.07, 0.88)), bareMetalMat);
  skidPlate.position.set(0, 0.5, 2.09);
  skidPlate.rotation.x = -0.56;
  chassis.add(skidPlate);

  // Dark recessed front radiator grille
  const grille = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.12, 0.28, 0.08)), matteTrimMat);
  grille.position.set(0, 0.84, 2.25);
  chassis.add(grille);

  // Sloped hood aero stripe & twin recessed vents
  const hoodStripe = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.84, 0.03, 1.28)), accentMat);
  hoodStripe.position.set(0, 1.15, 1.3);
  hoodStripe.rotation.x = 0.06;
  chassis.add(hoodStripe);

  for (const vx of [-0.3, 0.3]) {
    const vent = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.22, 0.04, 0.46)), matteTrimMat);
    vent.position.set(vx, 1.17, 1.36);
    vent.rotation.x = 0.06;
    chassis.add(vent);
  }

  // Smooth curved wheel-arch fender flares
  const flareShape = new THREE.Shape();
  flareShape.absarc(0, 0, 0.68, 0.22, Math.PI - 0.22, false);
  flareShape.absarc(0, 0, 0.56, Math.PI - 0.22, 0.22, true);
  flareShape.closePath();
  const flareGeo = gTrack(
    new THREE.ExtrudeGeometry(flareShape, {
      depth: 0.28,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 14,
    })
  );
  flareGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    for (const wz of [1.47, -1.47]) {
      const flare = new THREE.Mesh(flareGeo, matteTrimMat);
      flare.position.set(side > 0 ? 0.78 : -1.06, 0.56, wz);
      flare.castShadow = true;
      chassis.add(flare);
    }

    // Side mirrors with thin arms
    const mArm = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.22, 0.035, 0.04)), matteTrimMat);
    mArm.position.set(side * 0.88, 1.24, 0.58);
    chassis.add(mArm);
    const mHead = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.16, 0.1, 0.065)), accentMat);
    mHead.position.set(side * 0.99, 1.25, 0.58);
    chassis.add(mHead);

    // Side doors lower trim rails
    const rail = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.1, 0.09, 1.72)), darkSteelMat);
    rail.position.set(side * 0.88, 0.54, 0);
    chassis.add(rail);
  }

  // --- 2. Smooth Bent Tubular Roll Cage (TubeGeometry) ---
  for (const s of [-0.67, 0.67]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s, 0.98, 0.84),
      new THREE.Vector3(s, 1.62, 0.36),
      new THREE.Vector3(s, 1.66, -0.78),
      new THREE.Vector3(s, 1.12, -1.86),
    ]);
    const tubeGeo = gTrack(new THREE.TubeGeometry(curve, 22, 0.044, 8, false));
    const tube = new THREE.Mesh(tubeGeo, darkSteelMat);
    tube.castShadow = true;
    chassis.add(tube);

    // Diagonal B-pillar brace
    const bCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s, 1.0, -0.68),
      new THREE.Vector3(s, 1.65, -0.78),
    ]);
    chassis.add(new THREE.Mesh(gTrack(new THREE.TubeGeometry(bCurve, 4, 0.036, 6, false)), darkSteelMat));
  }

  const roofPlate = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.36, 0.06, 1.16)), accentMat);
  roofPlate.position.set(0, 1.68, -0.22);
  roofPlate.castShadow = true;
  chassis.add(roofPlate);

  // Subtle tinted wrap-around windshield
  const windshield = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.34, 0.56, 0.03)), glassMat);
  windshield.position.set(0, 1.38, 0.56);
  windshield.rotation.x = -0.52;
  chassis.add(windshield);

  // Roof LED Lightbar & whip radio antenna
  const lbHousing = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.06, 0.08, 0.12)), darkSteelMat);
  lbHousing.position.set(0, 1.75, 0.32);
  chassis.add(lbHousing);
  const lbLens = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.96, 0.045, 0.04)), drlMat);
  lbLens.position.set(0, 1.75, 0.38);
  chassis.add(lbLens);

  const antenna = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.01, 0.02, 1.48, 5)), bareMetalMat);
  antenna.position.set(0.58, 2.38, -0.78);
  antenna.rotation.x = -0.15;
  chassis.add(antenna);

  const roofCan = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.46, 0.2, 0.36)), spareRedMat);
  roofCan.position.set(-0.28, 1.81, -0.34);
  chassis.add(roofCan);

  // --- 3. Detailed Interior Driver Cockpit (Animated Steering Wheel + Gauges!) ---
  const dashBody = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.34, 0.28, 0.44)), interiorMat);
  dashBody.position.set(0, 1.07, 0.52);
  chassis.add(dashBody);

  const binnacle = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.46, 0.14, 0.06)), gaugeMat);
  binnacle.position.set(-0.34, 1.18, 0.32);
  binnacle.rotation.x = -0.25;
  chassis.add(binnacle);

  const steeringWheel = new THREE.Group();
  steeringWheel.name = 'Steering_Wheel';
  steeringWheel.position.set(-0.34, 1.16, 0.15);
  steeringWheel.rotation.x = -0.36;
  const swRim = new THREE.Mesh(gTrack(new THREE.TorusGeometry(0.155, 0.018, 8, 20)), matteTrimMat);
  steeringWheel.add(swRim);
  const swBar = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.28, 0.032, 0.02)), bareMetalMat);
  steeringWheel.add(swBar);
  const swCenter = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 10)), accentMat);
  swCenter.rotation.x = Math.PI / 2;
  steeringWheel.add(swCenter);
  chassis.add(steeringWheel);

  // Center console shifter
  const shifter = new THREE.Mesh(gTrack(new THREE.CylinderGeometry(0.015, 0.018, 0.34, 6)), bareMetalMat);
  shifter.position.set(0.02, 1.02, 0.16);
  shifter.rotation.x = -0.18;
  chassis.add(shifter);

  // Bucket racing seats
  for (const sx of [-0.36, 0.36]) {
    const seatBack = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.42, 0.62, 0.12)), interiorMat);
    seatBack.position.set(sx, 1.15, -0.24);
    seatBack.rotation.x = -0.2;
    chassis.add(seatBack);
    const seatBase = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.42, 0.12, 0.44)), interiorMat);
    seatBase.position.set(sx, 0.85, -0.04);
    chassis.add(seatBase);
  }

  // --- 4. Upgradeable Armor Plate Groups (Garage) ---
  const reinforcedArmorGroup = new THREE.Group();
  const bullbar = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.58, 0.16, 0.2)), armorPlateMat);
  bullbar.position.set(0, 0.72, 2.34);
  reinforcedArmorGroup.add(bullbar);
  for (const s of [-0.9, 0.9]) {
    const skirt = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.08, 0.3, 1.56)), armorPlateMat);
    skirt.position.set(s, 0.76, -0.02);
    reinforcedArmorGroup.add(skirt);
  }
  chassis.add(reinforcedArmorGroup);

  const heavyArmorGroup = new THREE.Group();
  const plow = new THREE.Mesh(gTrack(new THREE.BoxGeometry(2.04, 0.42, 0.15)), armorPlateMat);
  plow.position.set(0, 0.56, 2.48);
  plow.rotation.x = 0.4;
  heavyArmorGroup.add(plow);
  for (const rx of [-0.72, 0, 0.72]) {
    const rib = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.1, 0.46, 0.3)), bareMetalMat);
    rib.position.set(rx, 0.56, 2.42);
    heavyArmorGroup.add(rib);
  }
  for (let i = -2; i <= 2; i++) {
    const louver = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.04, 0.54, 0.035)), darkSteelMat);
    louver.position.set(i * 0.28, 1.39, 0.59);
    louver.rotation.x = -0.52;
    heavyArmorGroup.add(louver);
  }
  for (const s of [-0.96, 0.96]) {
    const flank = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.1, 0.34, 1.24)), armorPlateMat);
    flank.position.set(s, 0.95, -0.58);
    heavyArmorGroup.add(flank);
  }
  chassis.add(heavyArmorGroup);

  // --- 5. Modern Projector Headlights (No fake daytime glow cones!) & LED Taillight Bar ---
  for (const hx of [-0.62, 0.62]) {
    const housing = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.28, 0.14, 0.08)), darkSteelMat);
    housing.position.set(hx, 0.89, 2.24);
    chassis.add(housing);
    const lens = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.22, 0.08, 0.03)), headlightMat);
    lens.position.set(hx, 0.9, 2.29);
    chassis.add(lens);
    const drl = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.24, 0.025, 0.03)), drlMat);
    drl.position.set(hx, 0.84, 2.29);
    chassis.add(drl);
  }

  // Sleek full-width rear LED taillight bar
  const tailBar = new THREE.Mesh(gTrack(new THREE.BoxGeometry(1.56, 0.085, 0.06)), brakeLightMat);
  tailBar.position.set(0, 0.96, -2.18);
  chassis.add(tailBar);

  // Rear engine block, dual exhaust pipes & boost flames
  const engineBlock = new THREE.Mesh(gTrack(new THREE.BoxGeometry(0.88, 0.44, 0.78)), bareMetalMat);
  engineBlock.position.set(0, 1.05, -1.52);
  chassis.add(engineBlock);

  const exhaustGeo = gTrack(new THREE.CylinderGeometry(0.065, 0.085, 0.68, 8));
  exhaustGeo.rotateX(0.46);
  const flameGeo = gTrack(new THREE.ConeGeometry(0.13, 0.85, 8));
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.45);

  const boostFlameLeft = new THREE.Mesh(flameGeo, flameMat);
  boostFlameLeft.position.set(-0.34, 0.92, -2.26);
  boostFlameLeft.visible = false;
  chassis.add(boostFlameLeft);
  const boostFlameRight = new THREE.Mesh(flameGeo, flameMat);
  boostFlameRight.position.set(0.34, 0.92, -2.26);
  boostFlameRight.visible = false;
  chassis.add(boostFlameRight);

  for (const ex of [-0.34, 0.34]) {
    const pipe = new THREE.Mesh(exhaustGeo, bareMetalMat);
    pipe.position.set(ex, 0.96, -2.0);
    chassis.add(pipe);
  }

  // Rear tilted spare tire on custom lathe tire geo
  const tireGeo = gTrack(buildRoundedTireGeometry());
  const rimGeo = gTrack(new THREE.CylinderGeometry(0.29, 0.29, 0.46, 16));
  rimGeo.rotateZ(Math.PI / 2);

  const spareTire = new THREE.Mesh(tireGeo, tireMat);
  spareTire.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.56);
  spareTire.scale.set(0.85, 0.85, 0.85);
  spareTire.position.set(0, 1.42, -1.72);
  spareTire.castShadow = true;
  chassis.add(spareTire);

  // --- 6. Four Rounded-Shoulder Off-Road Wheels + Brake Rotors + Calipers ---
  const spokeGeo = gTrack(new THREE.BoxGeometry(0.49, 0.5, 0.06));
  const rotorGeo = gTrack(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 14));
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = gTrack(new THREE.BoxGeometry(0.09, 0.14, 0.12));
  const hubGeo = gTrack(new THREE.CylinderGeometry(0.1, 0.1, 0.53, 8));
  hubGeo.rotateZ(Math.PI / 2);
  const coilGeo = gTrack(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 8));
  const shaftGeo = gTrack(new THREE.CylinderGeometry(0.036, 0.036, 0.78, 6));
  const armGeo = gTrack(new THREE.BoxGeometry(0.64, 0.055, 0.14));

  const wheelSpecs: Array<{ x: number; y: number; z: number; isFront: boolean; name: string }> = [
    { x: -1.1, y: 0.54, z: 1.47, isFront: true, name: 'Wheel_FL' },
    { x: 1.1, y: 0.54, z: 1.47, isFront: true, name: 'Wheel_FR' },
    { x: -1.12, y: 0.54, z: -1.47, isFront: false, name: 'Wheel_RL' },
    { x: 1.12, y: 0.54, z: -1.47, isFront: false, name: 'Wheel_RR' },
  ];

  const wheels: WheelAssembly[] = wheelSpecs.map((ws) => {
    const pivot = new THREE.Group();
    pivot.name = ws.name;
    pivot.position.set(ws.x, ws.y, ws.z);

    const spinGroup = new THREE.Group();
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    spinGroup.add(tireMesh);

    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rimMesh);

    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(spokeGeo, bareMetalMat);
      spoke.rotation.x = (s * Math.PI) / 3;
      spinGroup.add(spoke);
    }

    const hub = new THREE.Mesh(hubGeo, accentMat);
    spinGroup.add(hub);
    pivot.add(spinGroup);

    // Non-rotating brake rotor & red caliper + coil-over suspension
    const sideSign = ws.x > 0 ? 1 : -1;
    const rotor = new THREE.Mesh(rotorGeo, bareMetalMat);
    rotor.position.x = -sideSign * 0.1;
    pivot.add(rotor);
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(-sideSign * 0.1, 0.14, 0.14);
    pivot.add(caliper);

    const shaft = new THREE.Mesh(shaftGeo, bareMetalMat);
    shaft.position.set(-sideSign * 0.25, 0.36, 0);
    shaft.rotation.z = sideSign * 0.38;
    pivot.add(shaft);
    const coil = new THREE.Mesh(coilGeo, coilSpringMat);
    coil.position.set(-sideSign * 0.28, 0.42, 0);
    coil.rotation.z = sideSign * 0.38;
    pivot.add(coil);

    const arm = new THREE.Mesh(armGeo, darkSteelMat);
    arm.position.set(-sideSign * 0.34, 0.04, 0);
    pivot.add(arm);

    root.add(pivot);

    return {
      pivot,
      spinGroup,
      tireMesh,
      rimMesh,
      restPos: new THREE.Vector3(ws.x, ws.y, ws.z),
      isFront: ws.isFront,
    };
  });

  // --- 7. Soft Contact Shadow Plane ---
  const shadowGeo = gTrack(new THREE.PlaneGeometry(3.8, 5.7));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = mTrack(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.position.y = 0.08;
  root.add(shadowPlane);

  const applyLoadout = (loadout: BuggyLoadout) => {
    const paint =
      PAINT_WEAR_OPTIONS.find((p) => p.id === loadout.paintWear) ?? PAINT_WEAR_OPTIONS[1];
    bodyPaintMat.map = paint.id === 'rust' ? textures.buggyPlateRust : textures.buggyPlate;
    bodyPaintMat.color.set(paint.color);
    bodyPaintMat.roughness = paint.roughness;
    bodyPaintMat.metalness = paint.metalness;
    bodyPaintMat.clearcoat = paint.id === 'factory' ? 0.9 : paint.id === 'rust' ? 0.05 : 0.45;
    bodyPaintMat.needsUpdate = true;
    accentMat.color.set(paint.accent);

    reinforcedArmorGroup.visible =
      loadout.armorPlates === 'reinforced' || loadout.armorPlates === 'heavy';
    heavyArmorGroup.visible = loadout.armorPlates === 'heavy';

    const widthScale =
      loadout.tireTread === 'dunepaddle'
        ? 1.24
        : loadout.tireTread === 'rallyslick'
        ? 0.9
        : 1.0;
    const radScale =
      loadout.tireTread === 'dunepaddle'
        ? 1.05
        : loadout.tireTread === 'rallyslick'
        ? 0.96
        : 1.0;
    for (const w of wheels) {
      w.spinGroup.scale.set(widthScale, radScale, radScale);
    }
    coilSpringMat.color.set(
      loadout.tireTread === 'dunepaddle'
        ? '#ea580c'
        : loadout.tireTread === 'rallyslick'
        ? '#0284c7'
        : '#d97706'
    );
  };

  applyLoadout(DEFAULT_LOADOUT);

  return {
    root,
    chassis,
    wheels,
    steeringWheel,
    shadowPlane,
    brakeLightMat,
    boostFlameLeft,
    boostFlameRight,
    applyLoadout,
    updateVisuals({
      steerAngle,
      wheelSpin,
      suspOffsets,
      pitch,
      roll,
      heave,
      braking,
      boosting,
      groundClearance,
      elapsed,
    }) {
      chassis.position.y = Math.max(-0.06, heave);
      chassis.rotation.x = pitch;
      chassis.rotation.z = roll;
      // Animate cockpit steering wheel live with front wheel steer angle
      steeringWheel.rotation.z = -steerAngle * 2.4;

      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        w.pivot.position.y = w.restPos.y + Math.max(-0.14, suspOffsets[i]);
        w.pivot.rotation.y = w.isFront ? steerAngle : 0;
        w.spinGroup.rotation.x = wheelSpin;
      }

      brakeLightMat.emissiveIntensity = braking ? 2.8 : 0.65;
      boostFlameLeft.visible = boosting;
      boostFlameRight.visible = boosting;
      if (boosting) {
        boostFlameLeft.scale.set(1, 1, 0.82 + Math.sin(elapsed * 55) * 0.28);
        boostFlameRight.scale.set(1, 1, 0.86 + Math.cos(elapsed * 49) * 0.24);
      }

      const shadowScale = THREE.MathUtils.clamp(1 + groundClearance * 0.14, 1, 1.8);
      shadowPlane.scale.set(shadowScale, 1, shadowScale);
      shadowPlane.position.y = 0.04 - groundClearance;
      shadowMat.opacity = THREE.MathUtils.clamp(0.56 - groundClearance * 0.16, 0.08, 0.56);
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
