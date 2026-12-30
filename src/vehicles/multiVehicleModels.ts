import * as THREE from 'three';
import type { ArmorTierId, CarBrandDef, DecalId, NitroTierId, VehicleId } from '../game/types';
import { CAR_BRAND_MAP } from '../game/catalog';

// High-detail beveled PBR 3D vehicle builders:
//   - 6 multi-brand cars (Coupe, Sedan, SUV, Rally, Tactical 4x4, Supercar) with sculpted side profiles,
//     raked windshields, physical clearcoat paint, alloy spokes, brake discs/calipers & treaded tires
//   - Yellow checker Taxi
//   - Speedboat & Patrol Ship with curved V-hull draft BELOW y=0 so waterline sits realistically IN water
//   - Propeller Aeroplane & Swept-wing Fighter Jet with LatheGeometry fuselages & airfoil wings
//   - Realistic 3D Cockpit / Dashboard rig with moving steering wheel, speedometer & RPM dials

export interface ArticulatedCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivots: THREE.Group[]; // [FL, FR, RL, RR]
  wheelMeshes: THREE.Object3D[];
  wheelBaseY: number;
  brakeLights: THREE.MeshBasicMaterial;
  headLights: THREE.MeshBasicMaterial;
  applyCarBrand: (brand: CarBrandDef, customColor?: string) => void;
  setDoorsOpen: (open: boolean) => void;
  applyImpactDeform: (localPoint: THREE.Vector3, strength: number) => void;
  resetDeform: () => void;
  dispose: () => void;
}

function createDecalTexture(baseHex: string, accentHex: string, decal: DecalId): THREE.CanvasTexture | null {
  if (decal === 'clean' || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  if (decal === 'stripes') {
    ctx.fillStyle = '#18181b';
    ctx.fillRect(104, 0, 20, 256);
    ctx.fillRect(132, 0, 20, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(98, 0, 4, 256);
    ctx.fillRect(154, 0, 4, 256);
  } else if (decal === 'hazard') {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 176, 256, 48);
    ctx.fillStyle = '#18181b';
    for (let x = -48; x < 304; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 224);
      ctx.lineTo(x + 16, 224);
      ctx.lineTo(x + 36, 176);
      ctx.lineTo(x + 20, 176);
      ctx.closePath();
      ctx.fill();
    }
  } else if (decal === 'warband') {
    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(0, 0, 256, 60);
    ctx.fillStyle = '#e7e5e4';
    for (let x = 24; x < 240; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 90);
      ctx.lineTo(x + 22, 130);
      ctx.lineTo(x - 10, 130);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, 175);
    ctx.lineTo(256, 195);
    ctx.stroke();
  } else if (decal === 'scorched') {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(18,16,15,0.68)');
    grad.addColorStop(0.55, 'rgba(110,58,28,0.34)');
    grad.addColorStop(1, 'rgba(20,18,16,0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,35,20,0.28)' : 'rgba(15,14,12,0.25)';
      ctx.fillRect((i * 47) % 256, (i * 83) % 256, 18, 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCarSideProfile(L: number, H: number, rW: number, category: CarBrandDef['category']): THREE.Shape {
  const half = L * 0.5;
  const baseY = rW * 0.86;
  const beltY = baseY + H * 0.44;
  const roofY = baseY + H * 0.86;
  const isSuv = category === 'SUV' || category === 'Tactical 4x4';
  const isSuper = category === 'Supercar';
  const isCoupe = category === 'Coupe' || category === 'Rally';

  const s = new THREE.Shape();
  // Note: ExtrudeGeometry depth is along +Z -> after rotateY(-Math.PI/2), +X in shape maps to +Z (forward)!
  s.moveTo(-half + 0.14, baseY);
  s.lineTo(half - 0.18, baseY);
  s.quadraticCurveTo(half + 0.04, baseY + 0.02, half + 0.02, baseY + (isSuper ? 0.28 : 0.42));
  // Sloped nose / hood line
  const hoodTopY = isSuper ? beltY - 0.1 : isSuv ? beltY + 0.05 : beltY - 0.04;
  const cowlX = isSuper ? half * 0.34 : isSuv ? half * 0.38 : half * 0.32;
  s.quadraticCurveTo(half * 0.72, hoodTopY + 0.04, cowlX, beltY);

  // Raked windshield
  const roofFrontX = isSuper ? half * 0.02 : isSuv ? half * 0.14 : half * 0.06;
  s.lineTo(roofFrontX, roofY);

  // Roofline
  const roofRearX = isSuv ? -half * 0.84 : isSuper ? -half * 0.42 : isCoupe ? -half * 0.46 : -half * 0.56;
  s.lineTo(roofRearX, roofY);

  // Sloped rear fastback / SUV hatch
  if (isSuv) {
    s.lineTo(-half + 0.06, beltY + 0.06);
  } else {
    s.lineTo(-half * 0.82, beltY + 0.02);
    s.lineTo(-half + 0.04, beltY - 0.02);
  }
  s.quadraticCurveTo(-half - 0.02, baseY + 0.28, -half + 0.14, baseY);
  return s;
}

export function createBrandCarModel(
  vehicleId: VehicleId,
  options?: {
    isTaxi?: boolean;
    customColor?: string;
    armorPlates?: ArmorTierId;
    nitroTier?: NitroTierId;
    decal?: DecalId;
    tireTread?: THREE.Texture;
    tireNormal?: THREE.Texture;
  }
): ArticulatedCarRig {
  const brand = CAR_BRAND_MAP[vehicleId] ?? CAR_BRAND_MAP.valkyrie_gt;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const bodyColor = options?.isTaxi ? '#d9a416' : (options?.customColor ?? brand.colorHex);
  const decalTex = options?.isTaxi
    ? null
    : createDecalTexture(bodyColor, brand.accentHex, options?.decal ?? 'clean');
  const isScorched = options?.decal === 'scorched';
  const paintMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: decalTex ? '#ffffff' : bodyColor,
      map: decalTex ?? undefined,
      roughness: isScorched ? 0.72 : 0.26,
      metalness: isScorched ? 0.34 : 0.62,
      clearcoat: isScorched ? 0.1 : 0.88,
      clearcoatRoughness: 0.12,
    })
  );
  const trimMat = tm(
    new THREE.MeshStandardMaterial({
      color: options?.isTaxi ? '#1d1d1f' : brand.accentHex,
      roughness: 0.42,
      metalness: 0.45,
    })
  );
  const darkMat = tm(
    new THREE.MeshStandardMaterial({ color: '#1b1d21', roughness: 0.82, metalness: 0.2 })
  );
  const chromeMat = tm(
    new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.22, metalness: 0.9 })
  );
  const glassMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: '#16242f',
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.76,
    })
  );
  const tireMat = tm(
    new THREE.MeshStandardMaterial({
      color: '#202124',
      map: options?.tireTread ?? null,
      normalMap: options?.tireNormal ?? null,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const rimMat = tm(
    new THREE.MeshStandardMaterial({ color: '#b8c0c8', roughness: 0.26, metalness: 0.88 })
  );
  const headLights = tm(new THREE.MeshBasicMaterial({ color: '#f8f3e3' }));
  const brakeLights = tm(new THREE.MeshBasicMaterial({ color: '#8f1d1d' }));

  const L = brand.length;
  const W = brand.width;
  const H = brand.height;
  const rW = brand.wheelRadius;
  const baseY = rW * 0.86;
  const beltY = baseY + H * 0.44;
  const roofY = baseY + H * 0.86;
  const isSuv = brand.category === 'SUV' || brand.category === 'Tactical 4x4';
  const isSuper = brand.category === 'Supercar';

  // 1. Sculpted beveled side-profile body shell (ExtrudeGeometry)
  const profile = buildCarSideProfile(L, H, rW, brand.category);
  const bodyWidth = W * 0.92;
  const hullGeo = tg(
    new THREE.ExtrudeGeometry(profile, {
      depth: bodyWidth,
      bevelEnabled: true,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      bevelSegments: 3,
      curveSegments: 10,
    })
  );
  hullGeo.translate(0, 0, -bodyWidth * 0.5);
  hullGeo.rotateY(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, paintMat);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyGroup.add(hull);

  // Store original hull vertices for realistic impact dent deformation
  const hullPosAttr = hullGeo.attributes.position as THREE.BufferAttribute;
  const origHullPos = new Float32Array(hullPosAttr.array.length);
  origHullPos.set(hullPosAttr.array);

  // Openable left & right door accent panels (swing cleanly when entering/exiting)
  const doorPivots: THREE.Group[] = [];
  const doorW = isSuper ? L * 0.28 : L * 0.26;
  const doorH = (beltY - baseY) * 0.88;
  for (const sx of [-1, 1]) {
    const dp = new THREE.Group();
    dp.position.set(sx * (W * 0.495), baseY + 0.08 + doorH * 0.5, L * 0.14);
    const panel = new THREE.Mesh(tg(new THREE.BoxGeometry(0.055, doorH, doorW)), paintMat);
    panel.position.set(0, 0, -doorW * 0.5);
    panel.castShadow = true;
    dp.add(panel);
    if (options?.isTaxi || vehicleId === 'kestrel_sedan') {
      const band = new THREE.Mesh(tg(new THREE.BoxGeometry(0.062, 0.09, doorW * 0.96)), darkMat);
      band.position.set(0, -doorH * 0.15, -doorW * 0.5);
      dp.add(band);
    }
    bodyGroup.add(dp);
    doorPivots.push(dp);
  }

  // Dark underbody rocker sill panel for grounding & visual weight
  const sill = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.98, 0.14, L * 0.88)), darkMat);
  sill.position.set(0, baseY + 0.04, 0);
  bodyGroup.add(sill);

  // Front aero splitter & recessed radiator grille with chrome surround
  const splitter = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.96, 0.06, 0.28)), darkMat);
  splitter.position.set(0, baseY + 0.02, L * 0.49);
  bodyGroup.add(splitter);

  const grilleBezel = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.58, 0.24, 0.08)), chromeMat);
  grilleBezel.position.set(0, baseY + 0.24, L * 0.5 + 0.05);
  const grilleInner = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.52, 0.19, 0.09)), darkMat);
  grilleInner.position.set(0, baseY + 0.24, L * 0.5 + 0.058);
  bodyGroup.add(grilleBezel, grilleInner);

  // Rear diffuser & twin chrome exhaust tips
  const diffuser = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.88, 0.16, 0.14)), darkMat);
  diffuser.position.set(0, baseY + 0.1, -L * 0.5 - 0.04);
  bodyGroup.add(diffuser);
  for (const sx of [-1, 1]) {
    const pipe = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.042, 0.046, 0.2, 12)), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(sx * W * 0.28, baseY + 0.09, -L * 0.51 - 0.03);
    bodyGroup.add(pipe);
  }

  // 2. Sculpted Recessed Windshield, Rear Window & Side Glass Band
  const winShape = new THREE.Shape();
  const wFrontBottom = isSuper ? L * 0.165 : isSuv ? L * 0.185 : L * 0.155;
  const wFrontTop = isSuper ? L * 0.008 : isSuv ? L * 0.068 : L * 0.028;
  const wRearTop = isSuv ? -L * 0.41 : isSuper ? -L * 0.205 : -L * 0.26;
  const wRearBottom = isSuv ? -L * 0.46 : isSuper ? -L * 0.37 : -L * 0.38;
  winShape.moveTo(wRearBottom, beltY + 0.02);
  winShape.lineTo(wFrontBottom, beltY + 0.02);
  winShape.lineTo(wFrontTop, roofY - 0.045);
  winShape.lineTo(wRearTop, roofY - 0.045);
  winShape.closePath();

  const winGeo = tg(
    new THREE.ExtrudeGeometry(winShape, {
      depth: W * 0.96,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    })
  );
  winGeo.translate(0, 0, -W * 0.48);
  winGeo.rotateY(-Math.PI / 2);
  const windows = new THREE.Mesh(winGeo, glassMat);
  bodyGroup.add(windows);

  // Subtle B-pillar dividers & door seam accent
  for (const sx of [-1, 1]) {
    const bPillar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.05, (roofY - beltY) * 0.88, 0.08)), darkMat);
    bPillar.position.set(sx * (W * 0.478), (roofY + beltY) * 0.5, -0.06);
    bodyGroup.add(bPillar);

    // Side mirrors with housing stalks
    const stalk = new THREE.Mesh(tg(new THREE.BoxGeometry(0.11, 0.04, 0.06)), darkMat);
    stalk.position.set(sx * (W * 0.5 + 0.02), beltY + 0.04, wFrontBottom - 0.08);
    const mirror = new THREE.Mesh(tg(new THREE.BoxGeometry(0.16, 0.085, 0.11)), paintMat);
    mirror.position.set(sx * (W * 0.5 + 0.09), beltY + 0.065, wFrontBottom - 0.08);
    bodyGroup.add(stalk, mirror);

    // Flush door handles
    const handle = new THREE.Mesh(tg(new THREE.BoxGeometry(0.032, 0.036, 0.2)), darkMat);
    handle.position.set(sx * (W * 0.5 + 0.03), beltY - 0.1, -0.2);
    bodyGroup.add(handle);
  }

  // Headlights & Taillights inside dark recessed bezels
  for (const sx of [-1, 1]) {
    const hlBezel = new THREE.Mesh(tg(new THREE.BoxGeometry(0.4, 0.14, 0.08)), darkMat);
    hlBezel.position.set(sx * W * 0.34, beltY - 0.14, L * 0.5 + 0.04);
    const hl = new THREE.Mesh(tg(new THREE.BoxGeometry(0.32, 0.085, 0.09)), headLights);
    hl.position.set(sx * W * 0.34, beltY - 0.14, L * 0.5 + 0.046);
    bodyGroup.add(hlBezel, hl);

    const tlBezel = new THREE.Mesh(tg(new THREE.BoxGeometry(0.44, 0.13, 0.08)), darkMat);
    tlBezel.position.set(sx * W * 0.32, beltY - 0.12, -L * 0.5 - 0.04);
    const tl = new THREE.Mesh(tg(new THREE.BoxGeometry(0.36, 0.075, 0.09)), brakeLights);
    tl.position.set(sx * W * 0.32, beltY - 0.12, -L * 0.5 - 0.046);
    bodyGroup.add(tlBezel, tl);
  }

  // Roof antenna
  const antenna = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.01, 0.018, 0.22, 6)), darkMat);
  antenna.rotation.x = -0.35;
  antenna.position.set(0, roofY + 0.12, wRearTop + 0.24);
  bodyGroup.add(antenna);

  // Taxi sign / Spoiler / Carbon Trim / Armored Warlord X Roof Rack
  const isCityCab = Boolean(options?.isTaxi) || vehicleId === 'kestrel_sedan';
  const isWarlord = vehicleId === 'ironclad_4x4';
  if (isCityCab) {
    const sBase = new THREE.Mesh(tg(new THREE.BoxGeometry(0.52, 0.18, 0.24)), headLights);
    sBase.position.set(0, roofY + 0.14, 0.02);
    const sFrame = new THREE.Mesh(tg(new THREE.BoxGeometry(0.56, 0.05, 0.26)), darkMat);
    sFrame.position.set(0, roofY + 0.05, 0.02);
    const stripe = new THREE.Mesh(tg(new THREE.BoxGeometry(W + 0.09, 0.08, L * 0.72)), darkMat);
    stripe.position.set(0, baseY + 0.28, 0);
    bodyGroup.add(sBase, sFrame, stripe);
  } else if (isSuper || brand.category === 'Rally') {
    const carbonMat = tm(new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.34, metalness: 0.52 }));
    // Carbon fiber hood vent insert
    const hoodVent = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.42, 0.04, L * 0.16)), carbonMat);
    hoodVent.position.set(0, beltY + 0.03, L * 0.28);
    bodyGroup.add(hoodVent);
    const wing = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.96, 0.055, 0.28)), carbonMat);
    wing.position.set(0, beltY + 0.26, -L * 0.45);
    bodyGroup.add(wing);
    for (const sx of [-0.36, 0.36]) {
      const strut = new THREE.Mesh(tg(new THREE.BoxGeometry(0.05, 0.26, 0.16)), darkMat);
      strut.position.set(sx * W, beltY + 0.13, -L * 0.45);
      bodyGroup.add(strut);
    }
  } else if (isSuv) {
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(tg(new THREE.BoxGeometry(0.055, 0.075, L * 0.48)), isWarlord ? darkMat : chromeMat);
      rail.position.set(sx * W * 0.36, roofY + 0.07, -L * 0.14);
      bodyGroup.add(rail);
    }
    if (isWarlord) {
      // Heavy armored front bullbar + dark roof rack bars + armored side steps
      const bull = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.92, 0.34, 0.14)), darkMat);
      bull.position.set(0, baseY + 0.28, L * 0.5 + 0.12);
      bodyGroup.add(bull);
      for (const rz of [-0.85, -0.35, 0.15]) {
        const cross = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.72, 0.045, 0.06)), darkMat);
        cross.position.set(0, roofY + 0.11, rz);
        bodyGroup.add(cross);
      }
      glassMat.color.set('#0a0e12');
      glassMat.opacity = 0.92;
    }
  }

  // Visible 3D Armor Plating Tiers
  const armorTier = options?.isTaxi ? 'lightweight' : (options?.armorPlates ?? 'lightweight');
  if (armorTier === 'reinforced' || armorTier === 'heavy' || armorTier === 'warlord') {
    const bullbar = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 0.88, 0.28, 0.12)), darkMat);
    bullbar.position.set(0, baseY + 0.24, L * 0.5 + 0.12);
    bullbar.castShadow = true;
    bodyGroup.add(bullbar);
  }
  if (armorTier === 'heavy' || armorTier === 'warlord') {
    for (const sx of [-1, 1]) {
      const skirt = new THREE.Mesh(tg(new THREE.BoxGeometry(0.07, 0.28, L * 0.64)), darkMat);
      skirt.position.set(sx * (W * 0.5 + 0.06), baseY + 0.22, 0);
      bodyGroup.add(skirt);
    }
    const plow = new THREE.Mesh(tg(new THREE.BoxGeometry(W * 1.04, 0.28, 0.2)), trimMat);
    plow.rotation.x = 0.38;
    plow.position.set(0, baseY + 0.16, L * 0.5 + 0.2);
    bodyGroup.add(plow);
  }
  if (armorTier === 'warlord') {
    for (let i = -2; i <= 2; i++) {
      const slat = new THREE.Mesh(tg(new THREE.BoxGeometry(0.04, (roofY - beltY) * 0.9, 0.05)), darkMat);
      slat.position.set(i * (W * 0.15), (roofY + beltY) * 0.5, wFrontTop + 0.16);
      slat.rotation.x = -0.68;
      bodyGroup.add(slat);
    }
  }

  // Visible 3D Nitro Boost Canisters
  const nitroTier = options?.isTaxi ? 'stock' : (options?.nitroTier ?? 'stock');
  if (nitroTier === 'twinstage' || nitroTier === 'overdrive') {
    const tankMat = tm(
      new THREE.MeshStandardMaterial({
        color: nitroTier === 'overdrive' ? '#ea580c' : '#0284c7',
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    const offsets = nitroTier === 'overdrive' ? [-0.24, 0, 0.24] : [-0.18, 0.18];
    for (const tx of offsets) {
      const tank = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.07, 0.07, 0.44, 12)), tankMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(tx, beltY + 0.08, -L * 0.4);
      bodyGroup.add(tank);
    }
  }

  // 3. Articulated Wheels: treaded tires, multi-spoke alloy rims, brake discs & calipers
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Object3D[] = [];
  const tireGeo = tg(new THREE.CylinderGeometry(rW, rW, 0.26, 20));
  tireGeo.rotateZ(Math.PI / 2);
  const rimBarrelGeo = tg(new THREE.CylinderGeometry(rW * 0.64, rW * 0.64, 0.23, 18));
  rimBarrelGeo.rotateZ(Math.PI / 2);
  const hubCapGeo = tg(new THREE.CylinderGeometry(rW * 0.16, rW * 0.16, 0.275, 12));
  hubCapGeo.rotateZ(Math.PI / 2);
  const spokeGeo = tg(new THREE.BoxGeometry(0.04, rW * 1.12, 0.055));
  const discGeo = tg(new THREE.CylinderGeometry(rW * 0.48, rW * 0.48, 0.05, 16));
  discGeo.rotateZ(Math.PI / 2);
  const caliperGeo = tg(new THREE.BoxGeometry(0.08, rW * 0.24, rW * 0.22));
  const caliperMat = tm(new THREE.MeshStandardMaterial({ color: brand.accentHex, roughness: 0.35, metalness: 0.65 }));
  const discMat = tm(new THREE.MeshStandardMaterial({ color: '#7a828a', roughness: 0.28, metalness: 0.88 }));
  const fenderGeo = tg(new THREE.TorusGeometry(rW * 1.07, 0.055, 8, 16, Math.PI));
  fenderGeo.rotateY(Math.PI / 2);

  const wx = W * 0.485;
  const wzFront = L * 0.31;
  const wzRear = -L * 0.305;
  const positions: Array<[number, number, number]> = [
    [-wx, rW, wzFront],
    [wx, rW, wzFront],
    [-wx, rW, wzRear],
    [wx, rW, wzRear],
  ];

  for (const [px, py, pz] of positions) {
    const fender = new THREE.Mesh(fenderGeo, darkMat);
    fender.position.set(px * 0.99, py + 0.03, pz);
    bodyGroup.add(fender);

    const pivot = new THREE.Group();
    pivot.position.set(px, py, pz);
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(px < 0 ? 0.04 : -0.04, rW * 0.14, rW * 0.26);
    pivot.add(caliper);

    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const barrel = new THREE.Mesh(rimBarrelGeo, darkMat);
    const hub = new THREE.Mesh(hubCapGeo, chromeMat);
    const disc = new THREE.Mesh(discGeo, discMat);
    spin.add(tire, barrel, hub, disc);

    // 5-spoke metallic alloy rim
    const sideOff = px < 0 ? -0.105 : 0.105;
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = sideOff;
      spoke.rotation.x = (sIdx * Math.PI * 2) / 5;
      spin.add(spoke);
    }

    pivot.add(spin);
    root.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(spin);
  }

  const applyCarBrand = (nextBrand: CarBrandDef, customColor?: string) => {
    paintMat.color.set(options?.isTaxi ? '#eab308' : (customColor ?? nextBrand.colorHex));
    trimMat.color.set(options?.isTaxi ? '#1d1d1f' : nextBrand.accentHex);
  };

  const setDoorsOpen = (open: boolean) => {
    doorPivots[0].rotation.y = open ? 0.78 : 0;
    doorPivots[1].rotation.y = open ? -0.78 : 0;
  };

  const applyImpactDeform = (localPoint: THREE.Vector3, strength: number) => {
    const amt = Math.max(0.05, Math.min(0.45, strength));
    const impactRadius = 1.45;
    const arr = hullPosAttr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const vx = arr[i];
      const vy = arr[i + 1];
      const vz = arr[i + 2];
      const d = Math.hypot(vx - localPoint.x, vy - localPoint.y, vz - localPoint.z);
      if (d < impactRadius) {
        const falloff = (1 - d / impactRadius);
        const push = falloff * falloff * amt;
        // Dent inward toward chassis center
        const cx = 0;
        const cy = baseY + H * 0.35;
        const cz = 0;
        const len = Math.hypot(vx - cx, vy - cy, vz - cz) || 1;
        arr[i] = vx - ((vx - cx) / len) * push;
        arr[i + 1] = vy - ((vy - cy) / len) * (push * 0.35);
        arr[i + 2] = vz - ((vz - cz) / len) * push;
      }
    }
    hullPosAttr.needsUpdate = true;
    hullGeo.computeVertexNormals();
  };

  const resetDeform = () => {
    (hullPosAttr.array as Float32Array).set(origHullPos);
    hullPosAttr.needsUpdate = true;
    hullGeo.computeVertexNormals();
  };

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelMeshes,
    wheelBaseY: rW,
    brakeLights,
    headLights,
    applyCarBrand,
    setDoorsOpen,
    applyImpactDeform,
    resetDeform,
    dispose() {
      decalTex?.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

// --- Water Vehicles: Tapered V-Hull Speedboat & Patrol Ship ---
// Local convention: waterline sits AT y = 0! Lower keel draft extends BELOW y = 0
// so boats sit naturally IN the water and NEVER float above it.
export function createBoatModel(isShip: boolean): { root: THREE.Group; prop: THREE.Object3D; dispose: () => void } {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const hullMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: isShip ? '#3e4852' : '#d8dfe5',
      roughness: isShip ? 0.42 : 0.28,
      metalness: isShip ? 0.35 : 0.14,
      clearcoat: isShip ? 0.15 : 0.65,
    })
  );
  const bottomHullMat = tm(
    new THREE.MeshStandardMaterial({
      color: isShip ? '#6e2323' : '#0c4a6e',
      roughness: 0.56,
      metalness: 0.15,
    })
  );
  const deckMat = tm(new THREE.MeshStandardMaterial({ color: isShip ? '#4d555e' : '#856442', roughness: 0.82 }));
  const steelMat = tm(new THREE.MeshStandardMaterial({ color: '#9aa3ad', roughness: 0.3, metalness: 0.84 }));
  const glassMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: '#172b38',
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.8,
    })
  );

  // Build pointed boat hull planform extruded vertically (Y = draft..gunwale)
  const makeHullShape = (halfW: number, rearZ: number, midZ: number, bowZ: number) => {
    const sh = new THREE.Shape();
    sh.moveTo(-halfW * 0.88, rearZ);
    sh.lineTo(halfW * 0.88, rearZ);
    sh.quadraticCurveTo(halfW * 1.05, midZ, 0, bowZ);
    sh.quadraticCurveTo(-halfW * 1.05, midZ, -halfW * 0.88, rearZ);
    return sh;
  };

  if (isShip) {
    // 17m Patrol Ship — keel draft reaches y = -0.82m below waterline!
    const lowShape = makeHullShape(2.35, -7.8, 3.2, 9.6);
    const lowGeo = tg(new THREE.ExtrudeGeometry(lowShape, { depth: 1.05, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 2 }));
    lowGeo.rotateX(Math.PI / 2); // shape X->X, shape Y->+Z, depth->-Y
    lowGeo.translate(0, 0.25, 0);
    const lowHull = new THREE.Mesh(lowGeo, bottomHullMat);
    root.add(lowHull);

    const upperShape = makeHullShape(2.45, -7.9, 3.4, 10.2);
    const upperGeo = tg(new THREE.ExtrudeGeometry(upperShape, { depth: 1.5, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.08, bevelSegments: 2 }));
    upperGeo.rotateX(Math.PI / 2);
    upperGeo.translate(0, 1.65, 0);
    const upperHull = new THREE.Mesh(upperGeo, hullMat);
    upperHull.castShadow = true;
    upperHull.receiveShadow = true;
    root.add(upperHull);

    const deckGeo = tg(new THREE.ExtrudeGeometry(makeHullShape(2.22, -7.5, 3.2, 9.4), { depth: 0.16, bevelEnabled: false }));
    deckGeo.rotateX(Math.PI / 2);
    deckGeo.translate(0, 1.78, 0);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.receiveShadow = true;
    root.add(deck);

    // Bridge superstructure + angled helm windows + radar mast
    const bridge = new THREE.Mesh(tg(new THREE.BoxGeometry(3.2, 2.15, 4.8)), hullMat);
    bridge.position.set(0, 2.82, -1.2);
    bridge.castShadow = true;
    root.add(bridge);

    const winBand = new THREE.Mesh(tg(new THREE.BoxGeometry(3.32, 0.72, 2.9)), glassMat);
    winBand.position.set(0, 3.3, -0.2);
    root.add(winBand);

    const roof = new THREE.Mesh(tg(new THREE.BoxGeometry(3.5, 0.22, 5.1)), hullMat);
    roof.position.set(0, 3.96, -1.2);
    root.add(roof);

    const mast = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.1, 0.16, 3.4, 10)), steelMat);
    mast.position.set(0, 5.65, -1.5);
    const radar = new THREE.Mesh(tg(new THREE.BoxGeometry(1.9, 0.16, 0.28)), hullMat);
    radar.position.set(0, 7.1, -1.5);
    root.add(mast, radar);

    // Side deck railings
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.04, 0.04, 12.2, 8)), steelMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * 2.18, 2.38, -0.8);
      root.add(rail);
    }
  } else {
    // 6.8m Tapered V-Hull Speedboat — keel draft sits at y = -0.40m below waterline!
    const lowShape = makeHullShape(1.12, -2.8, 1.4, 3.6);
    const lowGeo = tg(new THREE.ExtrudeGeometry(lowShape, { depth: 0.48, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 }));
    lowGeo.rotateX(Math.PI / 2);
    lowGeo.translate(0, 0.12, 0);
    const lowHull = new THREE.Mesh(lowGeo, bottomHullMat);
    root.add(lowHull);

    const upperShape = makeHullShape(1.22, -2.9, 1.6, 4.1);
    const upperGeo = tg(new THREE.ExtrudeGeometry(upperShape, { depth: 0.62, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 2 }));
    upperGeo.rotateX(Math.PI / 2);
    upperGeo.translate(0, 0.72, 0);
    const upperHull = new THREE.Mesh(upperGeo, hullMat);
    upperHull.castShadow = true;
    root.add(upperHull);

    const deckGeo = tg(new THREE.ExtrudeGeometry(makeHullShape(1.02, -2.6, 1.4, 3.5), { depth: 0.1, bevelEnabled: false }));
    deckGeo.rotateX(Math.PI / 2);
    deckGeo.translate(0, 0.78, 0);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    root.add(deck);

    // Swept glass windshield & helm console + twin bucket seats
    const console = new THREE.Mesh(tg(new THREE.BoxGeometry(1.1, 0.52, 0.8)), hullMat);
    console.position.set(0, 1.0, 0.65);
    const screen = new THREE.Mesh(tg(new THREE.BoxGeometry(1.85, 0.52, 0.12)), glassMat);
    screen.position.set(0, 1.15, 0.92);
    screen.rotation.x = -0.58;
    root.add(console, screen);

    for (const sx of [-0.42, 0.42]) {
      const seat = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.52, 0.48)), bottomHullMat);
      seat.position.set(sx, 0.96, -0.35);
      root.add(seat);
    }

    // Stern outboard motor cowling
    const outboard = new THREE.Mesh(tg(new THREE.BoxGeometry(0.42, 0.62, 0.52)), new THREE.MeshStandardMaterial({ color: '#1d2228', roughness: 0.35, metalness: 0.5 }));
    outboard.position.set(0, 0.82, -3.15);
    root.add(outboard);
  }

  const prop = new THREE.Group();
  const blade = new THREE.Mesh(tg(new THREE.BoxGeometry(isShip ? 0.95 : 0.48, 0.1, 0.08)), steelMat);
  const blade2 = new THREE.Mesh(tg(new THREE.BoxGeometry(0.1, isShip ? 0.95 : 0.48, 0.08)), steelMat);
  prop.add(blade, blade2);
  prop.position.set(0, isShip ? -0.32 : -0.18, isShip ? -8.2 : -3.22);
  root.add(prop);

  return {
    root,
    prop,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

// --- Air Vehicles: Rounded Lathe Fuselage Aeroplane & Swept-Wing Fighter Jet ---
export function createAircraftModel(isJet: boolean): { root: THREE.Group; prop: THREE.Object3D; dispose: () => void } {
  const root = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const bodyMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: isJet ? '#545f69' : '#d6dadf',
      roughness: isJet ? 0.38 : 0.34,
      metalness: isJet ? 0.72 : 0.3,
      clearcoat: isJet ? 0.25 : 0.55,
    })
  );
  const accentMat = tm(
    new THREE.MeshStandardMaterial({
      color: isJet ? '#273038' : '#b3382c',
      roughness: 0.44,
      metalness: 0.48,
    })
  );
  const canopyMat = tm(
    new THREE.MeshPhysicalMaterial({
      color: isJet ? '#1c3547' : '#1b2b38',
      roughness: 0.06,
      metalness: 0.35,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.8,
    })
  );
  const wheelMat = tm(new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.9 }));

  let prop: THREE.Object3D = new THREE.Group();

  if (isJet) {
    // Sleek 12.6m Swept-Wing Fighter Jet using smooth LatheGeometry fuselage
    const fusePts = [
      new THREE.Vector2(0.02, 7.6),
      new THREE.Vector2(0.32, 6.2),
      new THREE.Vector2(0.68, 4.0),
      new THREE.Vector2(0.84, 1.0),
      new THREE.Vector2(0.82, -2.5),
      new THREE.Vector2(0.66, -4.8),
      new THREE.Vector2(0.48, -5.8),
    ];
    const fuseGeo = tg(new THREE.LatheGeometry(fusePts, 20));
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, bodyMat);
    fuse.position.set(0, 1.5, 0);
    fuse.castShadow = true;
    root.add(fuse);

    // Bubble fighter canopy
    const canopy = new THREE.Mesh(tg(new THREE.SphereGeometry(0.56, 18, 12)), canopyMat);
    canopy.scale.set(0.84, 0.78, 2.75);
    canopy.position.set(0, 2.04, 2.3);
    root.add(canopy);

    // Swept delta wings (ExtrudeGeometry)
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 1.5);
    wingShape.lineTo(4.7, -1.8);
    wingShape.lineTo(4.7, -2.9);
    wingShape.lineTo(0, -1.8);
    wingShape.closePath();
    const wGeoR = tg(new THREE.ExtrudeGeometry(wingShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }));
    wGeoR.rotateX(Math.PI / 2);
    const wingR = new THREE.Mesh(wGeoR, bodyMat);
    wingR.position.set(0.4, 1.46, 0.4);
    wingR.castShadow = true;
    const wingL = wingR.clone();
    wingL.scale.x = -1;
    root.add(wingR, wingL);

    for (const sx of [-1, 1]) {
      const intake = new THREE.Mesh(tg(new THREE.BoxGeometry(0.58, 0.52, 2.6)), accentMat);
      intake.position.set(sx * 0.92, 1.38, 1.4);
      const hTail = new THREE.Mesh(tg(new THREE.BoxGeometry(1.9, 0.08, 1.25)), accentMat);
      hTail.position.set(sx * 1.25, 1.44, -4.4);
      hTail.rotation.y = sx * -0.28;
      const vFin = new THREE.Mesh(tg(new THREE.BoxGeometry(0.1, 1.9, 1.65)), accentMat);
      vFin.position.set(sx * 0.72, 2.42, -4.25);
      vFin.rotation.z = sx * -0.24;
      root.add(intake, hTail, vFin);
    }

    const nozzle = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.52, 0.44, 0.85, 16)), accentMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, 1.5, -5.85);
    root.add(nozzle);
    prop = nozzle;

    // Tricycle landing gear resting flush on y = 0
    for (const [gx, gz] of [[0, 3.8], [-1.45, -1.0], [1.45, -1.0]]) {
      const strut = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.055, 0.055, 1.15, 8)), accentMat);
      strut.position.set(gx, 0.68, gz);
      const wh = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14)), wheelMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(gx, 0.28, gz);
      root.add(strut, wh);
    }
  } else {
    // Smooth Cessna-style Utility Aeroplane (11.2m wingspan)
    const fusePts = [
      new THREE.Vector2(0.02, 3.8),
      new THREE.Vector2(0.45, 3.3),
      new THREE.Vector2(0.76, 1.9),
      new THREE.Vector2(0.78, -0.4),
      new THREE.Vector2(0.42, -2.5),
      new THREE.Vector2(0.2, -3.9),
    ];
    const fuseGeo = tg(new THREE.LatheGeometry(fusePts, 18));
    fuseGeo.rotateX(Math.PI / 2);
    const fuse = new THREE.Mesh(fuseGeo, bodyMat);
    fuse.scale.set(0.96, 0.92, 1.0);
    fuse.position.set(0, 1.52, 0);
    fuse.castShadow = true;
    root.add(fuse);

    const stripe = new THREE.Mesh(tg(new THREE.BoxGeometry(1.52, 0.18, 5.2)), accentMat);
    stripe.position.set(0, 1.38, -0.4);
    root.add(stripe);

    const wing = new THREE.Mesh(tg(new THREE.BoxGeometry(11.2, 0.14, 1.65)), bodyMat);
    wing.position.set(0, 2.28, 0.65);
    wing.castShadow = true;
    root.add(wing);

    const tailH = new THREE.Mesh(tg(new THREE.BoxGeometry(3.4, 0.1, 0.95)), bodyMat);
    tailH.position.set(0, 1.66, -3.55);
    const tailV = new THREE.Mesh(tg(new THREE.BoxGeometry(0.12, 1.7, 1.1)), accentMat);
    tailV.position.set(0, 2.46, -3.5);
    root.add(tailH, tailV);

    const glass = new THREE.Mesh(tg(new THREE.SphereGeometry(0.68, 16, 10)), canopyMat);
    glass.scale.set(1.06, 0.72, 1.48);
    glass.position.set(0, 1.9, 1.15);
    root.add(glass);

    const propGroup = new THREE.Group();
    propGroup.position.set(0, 1.52, 3.85);
    const spinner = new THREE.Mesh(tg(new THREE.ConeGeometry(0.22, 0.55, 14)), accentMat);
    spinner.rotation.x = Math.PI / 2;
    spinner.position.z = 0.2;
    const blade1 = new THREE.Mesh(tg(new THREE.BoxGeometry(2.35, 0.13, 0.05)), accentMat);
    const blade2 = new THREE.Mesh(tg(new THREE.BoxGeometry(0.13, 2.35, 0.05)), accentMat);
    propGroup.add(spinner, blade1, blade2);
    root.add(propGroup);
    prop = propGroup;

    for (const [gx, gz] of [[0, 2.8], [-1.35, -0.2], [1.35, -0.2]]) {
      const strut = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.055, 0.055, 1.05, 8)), accentMat);
      strut.position.set(gx, 0.62, gz);
      const wh = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.28, 0.28, 0.18, 14)), wheelMat);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(gx, 0.28, gz);
      root.add(strut, wh);
    }
  }

  return {
    root,
    prop,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

// --- Refined Realistic 3D Cockpit / Dashboard Overlay ---
export interface CockpitRig {
  root: THREE.Group;
  update: (params: {
    visible: boolean;
    steerAngle: number;
    speedKmh: number;
    rpmRatio: number;
    fuelPct: number;
    gear: string;
    boostPct: number;
  }) => void;
  dispose: () => void;
}

export function createRealisticCockpitRig(): CockpitRig {
  const root = new THREE.Group();
  root.visible = false;

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const tg = <T extends THREE.BufferGeometry>(g: T): T => { geos.push(g); return g; };
  const tm = <T extends THREE.Material>(m: T): T => { mats.push(m); return m; };

  const dashMat = tm(new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.88, metalness: 0.08 }));
  const leatherMat = tm(new THREE.MeshStandardMaterial({ color: '#242629', roughness: 0.72, metalness: 0.1 }));
  const aluminumMat = tm(new THREE.MeshStandardMaterial({ color: '#8d949c', roughness: 0.35, metalness: 0.78 }));

  const dash = new THREE.Mesh(tg(new THREE.BoxGeometry(1.55, 0.26, 0.36)), dashMat);
  dash.position.set(0, -0.34, -0.58);
  dash.rotation.x = 0.08;
  root.add(dash);

  const hood = new THREE.Mesh(tg(new THREE.BoxGeometry(0.46, 0.12, 0.26)), leatherMat);
  hood.position.set(-0.22, -0.17, -0.52);
  root.add(hood);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  const clusterTex = new THREE.CanvasTexture(canvas);
  clusterTex.colorSpace = THREE.SRGBColorSpace;
  const clusterMat = tm(new THREE.MeshBasicMaterial({ map: clusterTex }));
  const clusterScreen = new THREE.Mesh(tg(new THREE.PlaneGeometry(0.41, 0.15)), clusterMat);
  clusterScreen.position.set(-0.22, -0.225, -0.455);
  clusterScreen.rotation.x = -0.14;
  root.add(clusterScreen);

  const centerTrim = new THREE.Mesh(tg(new THREE.BoxGeometry(0.28, 0.13, 0.04)), aluminumMat);
  centerTrim.position.set(0.18, -0.21, -0.47);
  centerTrim.rotation.y = -0.12;
  root.add(centerTrim);

  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(tg(new THREE.BoxGeometry(0.055, 0.9, 0.08)), dashMat);
    pillar.position.set(sx * 0.72, 0.12, -0.54);
    pillar.rotation.z = sx * 0.22;
    root.add(pillar);
  }

  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(-0.22, -0.285, -0.35);
  wheelPivot.rotation.x = -0.28;
  const rim = new THREE.Mesh(tg(new THREE.TorusGeometry(0.135, 0.017, 10, 28)), leatherMat);
  wheelPivot.add(rim);
  const hub = new THREE.Mesh(tg(new THREE.CylinderGeometry(0.042, 0.042, 0.025, 14)), dashMat);
  hub.rotation.x = Math.PI / 2;
  wheelPivot.add(hub);
  for (const [ang] of [[0], [Math.PI], [-Math.PI / 2]]) {
    const spoke = new THREE.Mesh(tg(new THREE.BoxGeometry(0.12, 0.022, 0.016)), aluminumMat);
    spoke.rotation.z = ang;
    spoke.position.set(Math.cos(ang) * 0.068, Math.sin(ang) * 0.068, 0);
    wheelPivot.add(spoke);
  }
  root.add(wheelPivot);

  let lastDraw = 0;

  const drawGauge = (cx: number, cy: number, r: number, ratio: number, label: string, valText: string, accent: string) => {
    ctx.strokeStyle = '#333b44';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * 2.22);
    ctx.stroke();

    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.78, Math.PI * (0.78 + Math.min(1, Math.max(0, ratio)) * 1.44));
    ctx.stroke();

    const ang = Math.PI * (0.78 + Math.min(1, Math.max(0, ratio)) * 1.44);
    ctx.strokeStyle = '#f8f8f8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * (r - 10), cy + Math.sin(ang) * (r - 10));
    ctx.stroke();

    ctx.fillStyle = '#f5f5f5';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(valText, cx, cy + 28);
    ctx.fillStyle = '#9aa3ad';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(label, cx, cy + 44);
  };

  return {
    root,
    update({ visible, steerAngle, speedKmh, rpmRatio, fuelPct, gear }) {
      root.visible = visible;
      if (!visible) return;
      wheelPivot.rotation.z = steerAngle * 2.4;

      const now = performance.now();
      if (now - lastDraw < 65) return;
      lastDraw = now;

      ctx.fillStyle = '#0d1014';
      ctx.fillRect(0, 0, 512, 192);
      drawGauge(108, 102, 68, rpmRatio, 'RPM x1K', (rpmRatio * 7).toFixed(1), rpmRatio > 0.85 ? '#ef4444' : '#38bdf8');
      drawGauge(404, 102, 68, speedKmh / 240, 'KM/H', String(Math.round(speedKmh)), '#f59e0b');

      ctx.fillStyle = '#f8f8f8';
      ctx.font = 'bold 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(gear, 256, 98);
      ctx.fillStyle = '#9aa3ad';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillText('GEAR', 256, 118);

      ctx.fillStyle = '#252c35';
      ctx.fillRect(200, 140, 112, 12);
      ctx.fillStyle = fuelPct < 22 ? '#ef4444' : '#22c55e';
      ctx.fillRect(200, 140, Math.max(2, (fuelPct / 100) * 112), 12);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(`FUEL ${Math.round(fuelPct)}%`, 256, 170);

      clusterTex.needsUpdate = true;
    },
    dispose() {
      clusterTex.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
