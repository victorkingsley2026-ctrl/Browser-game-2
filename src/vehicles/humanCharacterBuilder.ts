import * as THREE from 'three';
import { OUTFIT_CATALOG } from '../game/catalog';
import type { CharacterAnimState, GenderId, OutfitId } from '../game/types';

export interface HumanCharacterOptions {
  gender: GenderId;
  outfit: OutfitId;
  skinColor?: string;
  hairColor?: string;
  suitColor?: string;
  fabricNormal?: THREE.Texture;
  fabricAlbedo?: THREE.Texture;
}

export interface ArticulatedHumanRig {
  root: THREE.Group;
  rightHandMount: THREE.Group;
  leftHandMount: THREE.Group;
  setAppearance: (opts: Partial<HumanCharacterOptions>) => void;
  updateAnimation: (elapsed: number, state: CharacterAnimState, dt: number, weaponKind?: 'none' | 'rifle' | 'pistol' | 'knife') => void;
  dispose: () => void;
}

interface LimbPivots {
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
}

// Smooth tapered cylinder/lathe segment builder for organic human limbs & torso
function makeLatheSegment(
  profile: Array<[number, number]>,
  radialSegs = 16
): THREE.LatheGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

function getOutfitPalette(outfit: OutfitId, fallbackSuit?: string) {
  const entry = OUTFIT_CATALOG[outfit] ?? OUTFIT_CATALOG.civilian;
  switch (outfit) {
    case 'street_jacket':
      return {
        top: '#242b33',
        innerShirt: '#d8d4cc',
        pants: '#2c3036',
        boots: '#241e1a',
        belt: '#1c1917',
        accent: '#b45309',
        vest: '#2b323a',
        pack: '#2f343a',
        collar: '#1f252c',
        isJacket: true,
        isCoat: false,
        hasHoodTrim: false,
        hasVest: false,
        hasHelmet: false,
        hasBeanie: false,
        hasPack: true,
        hasScarf: false,
        isMedic: false,
        roughness: 0.56,
        sheen: 0.22,
      };
    case 'desert_nomad':
      return {
        top: '#a08762',
        innerShirt: '#cfc2ab',
        pants: '#5d5342',
        boots: '#4d3a27',
        belt: '#3b2e22',
        accent: '#4a3d2b',
        vest: '#6e5c45',
        pack: '#63533f',
        collar: '#856e4d',
        isJacket: true,
        isCoat: true,
        hasHoodTrim: false,
        hasVest: false,
        hasHelmet: false,
        hasBeanie: false,
        hasPack: true,
        hasScarf: true,
        isMedic: false,
        roughness: 0.88,
        sheen: 0.35,
      };
    case 'winter_parka':
      return {
        top: '#284969',
        innerShirt: '#d8e2eb',
        pants: '#2a333c',
        boots: '#23272c',
        belt: '#1e2226',
        accent: '#dce6ee',
        vest: '#1f364d',
        pack: '#2a3846',
        collar: '#d7dfe6',
        isJacket: true,
        isCoat: true,
        hasHoodTrim: true,
        hasVest: true,
        hasHelmet: false,
        hasBeanie: true,
        hasPack: true,
        hasScarf: false,
        isMedic: false,
        roughness: 0.62,
        sheen: 0.18,
      };
    case 'medic_vest':
      return {
        top: '#34474e',
        innerShirt: '#d8dde0',
        pants: '#273036',
        boots: '#1f2224',
        belt: '#1b1d1e',
        accent: '#c92a2a',
        vest: '#2e3e45',
        pack: '#35484f',
        collar: '#29373d',
        isJacket: true,
        isCoat: false,
        hasHoodTrim: false,
        hasVest: true,
        hasHelmet: false,
        hasBeanie: false,
        hasPack: true,
        hasScarf: false,
        isMedic: true,
        roughness: 0.78,
        sheen: 0.28,
      };
    case 'army':
      return {
        top: '#4e5d3e',
        innerShirt: '#3d4930',
        pants: '#445036',
        boots: '#2a2621',
        belt: '#242620',
        accent: '#2c3423',
        vest: '#363d2d',
        pack: '#3d4534',
        collar: '#414d34',
        isJacket: true,
        isCoat: false,
        hasHoodTrim: false,
        hasVest: true,
        hasHelmet: true,
        hasBeanie: false,
        hasPack: true,
        hasScarf: false,
        isMedic: false,
        roughness: 0.85,
        sheen: 0.25,
      };
    default: // civilian
      return {
        top: fallbackSuit || entry.swatchHex || '#4f6272',
        innerShirt: '#e2e5e9',
        pants: '#2f3f52',
        boots: '#302b27',
        belt: '#241e19',
        accent: '#cbd5e1',
        vest: '#445464',
        pack: '#39414a',
        collar: '#3d4f5e',
        isJacket: false,
        isCoat: false,
        hasHoodTrim: false,
        hasVest: false,
        hasHelmet: false,
        hasBeanie: false,
        hasPack: false,
        hasScarf: false,
        isMedic: false,
        roughness: 0.86,
        sheen: 0.36,
      };
  }
}

export function createArticulatedHumanRig(initial: HumanCharacterOptions): ArticulatedHumanRig {
  const root = new THREE.Group();
  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const rightHandMount = new THREE.Group();
  const leftHandMount = new THREE.Group();

  let stateOpts: HumanCharacterOptions = { ...initial };
  let geos: THREE.BufferGeometry[] = [];
  let mats: THREE.Material[] = [];
  let pivots: LimbPivots | null = null;
  let breathPhase = Math.random() * Math.PI * 2;
  let walkCycle = 0;
  let disposed = false;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const disposeCurrent = () => {
    rightHandMount.removeFromParent();
    leftHandMount.removeFromParent();
    while (bodyRoot.children.length > 0) {
      bodyRoot.remove(bodyRoot.children[0]);
    }
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    geos = [];
    mats = [];
    pivots = null;
  };

  const makeFabricMat = (hex: string, roughness: number, sheen = 0.32, metalness = 0.04) =>
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness,
        metalness,
        sheen,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.35),
        normalMap: stateOpts.fabricNormal ?? null,
        normalScale: new THREE.Vector2(0.28, 0.28),
        map: stateOpts.fabricAlbedo ?? null,
      })
    );

  const buildBody = () => {
    // Preserve attached weapons inside mounts while rebuilding anatomy
    disposeCurrent();

    const isFemale = stateOpts.gender === 'female';
    const pal = getOutfitPalette(stateOpts.outfit, stateOpts.suitColor);

    const skinHex = stateOpts.skinColor || (isFemale ? '#d5a788' : '#c89574');
    const hairHex = stateOpts.hairColor || (isFemale ? '#352419' : '#261d16');

    const skinMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: skinHex,
        roughness: 0.62,
        metalness: 0.0,
        sheen: 0.14,
        sheenColor: new THREE.Color('#f4d2c1'),
      })
    );
    const hairMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: hairHex,
        roughness: 0.78,
        metalness: 0.05,
      })
    );
    const eyeWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#eceae6', roughness: 0.35 }));
    const irisMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3b4a58', roughness: 0.25 }));
    const lipMat = trackMat(new THREE.MeshStandardMaterial({ color: isFemale ? '#b36b67' : '#a87266', roughness: 0.52 }));
    const topMat = makeFabricMat(pal.top, pal.roughness, pal.sheen);
    const innerMat = makeFabricMat(pal.innerShirt, 0.9, 0.38);
    const collarMat = makeFabricMat(pal.collar, pal.roughness, pal.sheen);
    const pantsMat = makeFabricMat(pal.pants, 0.88, 0.24);
    const beltMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.belt, roughness: 0.65, metalness: 0.1 }));
    const buckleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9ea5ad', roughness: 0.32, metalness: 0.82 }));
    const bootMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.boots, roughness: 0.58, metalness: 0.08 }));
    const soleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1b1a18', roughness: 0.94, metalness: 0.02 }));
    const vestMat = makeFabricMat(pal.vest, 0.82, 0.18, 0.08);
    const packMat = makeFabricMat(pal.pack, 0.86, 0.22);
    const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: pal.accent, roughness: 0.62, metalness: 0.14 }));
    const furMat = trackMat(new THREE.MeshStandardMaterial({ color: '#d9d5ce', roughness: 0.96 }));

    // Real-life human proportions: Male ~1.80m, Female ~1.69m
    const hScale = isFemale ? 0.945 : 1.0;
    const shoulderW = isFemale ? 0.188 : 0.222;
    const hipW = isFemale ? 0.105 : 0.098;
    const waistW = isFemale ? 0.108 : 0.132;
    const chestW = isFemale ? 0.152 : 0.175;
    const chestDepthScale = isFemale ? 0.78 : 0.72;
    const limbScale = isFemale ? 0.88 : 1.0;

    // Ground-up Y heights so boot soles sit strictly at y = 0
    const ankleY = 0.085 * hScale;
    const kneeY = 0.48 * hScale;
    const hipY = 0.91 * hScale;

    const pelvis = new THREE.Group();
    pelvis.position.set(0, hipY, 0);
    bodyRoot.add(pelvis);

    // Sculpted pelvis / hip pants block
    const pelvisGeo = trackGeo(
      makeLatheSegment([
        [hipW * 1.15, -0.09 * hScale],
        [hipW * 1.48, -0.02 * hScale],
        [waistW * 1.14, 0.08 * hScale],
        [waistW * 1.02, 0.11 * hScale],
      ], 18)
    );
    const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
    pelvisMesh.scale.set(1.06, 1.0, isFemale ? 0.8 : 0.72);
    pelvisMesh.castShadow = true;
    pelvisMesh.receiveShadow = true;
    pelvis.add(pelvisMesh);

    // Leather belt + metallic buckle
    const beltGeo = trackGeo(new THREE.CylinderGeometry(waistW * 1.07, waistW * 1.12, 0.042, 18));
    const belt = new THREE.Mesh(beltGeo, beltMat);
    belt.scale.set(1.06, 1, isFemale ? 0.81 : 0.73);
    belt.position.set(0, 0.088 * hScale, 0);
    pelvis.add(belt);
    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.036, 0.022)), buckleMat);
    buckle.position.set(0, 0.088 * hScale, waistW * (isFemale ? 0.8 : 0.73) + 0.008);
    pelvis.add(buckle);

    // Spine & Upper Torso
    const spine = new THREE.Group();
    spine.position.set(0, 0.1 * hScale, 0);
    pelvis.add(spine);

    const abdomenGeo = trackGeo(
      makeLatheSegment([
        [waistW * 1.04, 0.0],
        [waistW * 1.02, 0.09 * hScale],
        [chestW * 0.88, 0.19 * hScale],
      ], 18)
    );
    const abdomen = new THREE.Mesh(abdomenGeo, topMat);
    abdomen.scale.set(1.05, 1, chestDepthScale * 0.96);
    abdomen.castShadow = true;
    abdomen.receiveShadow = true;
    spine.add(abdomen);

    const chest = new THREE.Group();
    chest.position.set(0, 0.18 * hScale, 0);
    spine.add(chest);

    const chestGeo = trackGeo(
      makeLatheSegment([
        [chestW * 0.88, 0.0],
        [chestW * 1.0, 0.09 * hScale],
        [chestW * 1.04, 0.19 * hScale],
        [shoulderW * 0.86, 0.25 * hScale],
        [0.08 * hScale, 0.29 * hScale],
      ], 20)
    );
    const chestMesh = new THREE.Mesh(chestGeo, topMat);
    chestMesh.scale.set(1.08, 1, chestDepthScale);
    chestMesh.castShadow = true;
    chestMesh.receiveShadow = true;
    chest.add(chestMesh);

    // Subtle contoured anatomical shaping for Female torso
    if (isFemale) {
      const bustGeo = trackGeo(new THREE.SphereGeometry(0.068, 14, 12));
      for (const sx of [-1, 1]) {
        const b = new THREE.Mesh(bustGeo, topMat);
        b.position.set(sx * 0.056, 0.135 * hScale, 0.066);
        b.scale.set(1.02, 0.88, 0.95);
        b.castShadow = true;
        chest.add(b);
      }
    }

    // Inner crew shirt V-collar peek
    const shirtPeek = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.062, 0.072, 0.065, 14)),
      innerMat
    );
    shirtPeek.position.set(0, 0.27 * hScale, 0.015);
    chest.add(shirtPeek);

    // Jacket collar / zipper placket or open lapels
    if (pal.isJacket) {
      const collar = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.076, pal.hasHoodTrim ? 0.032 : 0.02, 10, 18, Math.PI * 1.65)),
        pal.hasHoodTrim ? furMat : collarMat
      );
      collar.rotation.x = Math.PI / 2 - 0.15;
      collar.rotation.z = Math.PI * 0.67;
      collar.position.set(0, 0.275 * hScale, -0.008);
      chest.add(collar);

      // Front zipper/seam strip showing shirt underneath
      const placket = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.024, 0.34 * hScale, 0.018)),
        innerMat
      );
      placket.position.set(0, 0.08 * hScale, chestW * chestDepthScale + 0.01);
      chest.add(placket);
    }

    // Long coat / parka skirt hem hanging cleanly over hips
    if (pal.isCoat) {
      const coatHemGeo = trackGeo(
        makeLatheSegment([
          [waistW * 1.24, -0.21 * hScale],
          [waistW * 1.18, -0.09 * hScale],
          [waistW * 1.07, 0.02 * hScale],
        ], 18)
      );
      const coatHem = new THREE.Mesh(coatHemGeo, topMat);
      coatHem.scale.set(1.06, 1, isFemale ? 0.84 : 0.78);
      coatHem.position.set(0, -0.18 * hScale, 0);
      coatHem.castShadow = true;
      chest.add(coatHem);
    }

    // Optional Scarf / Shemagh (Desert Nomad)
    if (pal.hasScarf) {
      const scarf = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.082, 0.034, 10, 18)),
        accentMat
      );
      scarf.rotation.x = Math.PI / 2;
      scarf.position.set(0, 0.275 * hScale, 0.004);
      chest.add(scarf);
      const tail = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.072, 0.16, 0.02)),
        accentMat
      );
      tail.position.set(0.04, 0.19 * hScale, 0.11);
      tail.rotation.z = -0.15;
      chest.add(tail);
    }

    // Contoured Plate Carrier / Medic Vest (rounded bevel, NEVER a raw box!)
    if (pal.hasVest) {
      const vestShape = new THREE.Shape();
      const vw = chestW * 0.96;
      const vh = 0.28 * hScale;
      vestShape.moveTo(-vw * 0.8, 0);
      vestShape.lineTo(vw * 0.8, 0);
      vestShape.lineTo(vw * 0.9, vh * 0.72);
      vestShape.lineTo(vw * 0.56, vh);
      vestShape.lineTo(-vw * 0.56, vh);
      vestShape.lineTo(-vw * 0.9, vh * 0.72);
      vestShape.closePath();

      const plateDepth = chestW * chestDepthScale * 1.98;
      const vestGeo = trackGeo(
        new THREE.ExtrudeGeometry(vestShape, {
          depth: plateDepth,
          bevelEnabled: true,
          bevelSize: 0.018,
          bevelThickness: 0.016,
          bevelSegments: 3,
        })
      );
      vestGeo.translate(0, -0.02 * hScale, -plateDepth * 0.5);
      const vest = new THREE.Mesh(vestGeo, vestMat);
      vest.castShadow = true;
      chest.add(vest);

      // Mag pouches or Medic Red Cross on front plate
      if (pal.isMedic) {
        const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }));
        const badgeBg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.11, 0.015)), accentMat);
        badgeBg.position.set(0, 0.145 * hScale, plateDepth * 0.5 + 0.02);
        const cH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.074, 0.024, 0.02)), whiteMat);
        const cV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.074, 0.02)), whiteMat);
        cH.position.set(0, 0.145 * hScale, plateDepth * 0.5 + 0.022);
        cV.position.set(0, 0.145 * hScale, plateDepth * 0.5 + 0.022);
        chest.add(badgeBg, cH, cV);
      } else {
        const pouchGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.095, 0.036));
        for (const px of [-0.078, 0, 0.078]) {
          const p = new THREE.Mesh(pouchGeo, accentMat);
          p.position.set(px, 0.045 * hScale, plateDepth * 0.5 + 0.022);
          p.castShadow = true;
          chest.add(p);
        }
      }
    }

    // Contoured Backpack
    if (pal.hasPack) {
      const packShape = new THREE.Shape();
      const pw = 0.125 * hScale;
      const ph = 0.30 * hScale;
      packShape.moveTo(-pw + 0.03, 0);
      packShape.lineTo(pw - 0.03, 0);
      packShape.quadraticCurveTo(pw, 0, pw, 0.03);
      packShape.lineTo(pw, ph - 0.04);
      packShape.quadraticCurveTo(pw, ph, pw - 0.04, ph);
      packShape.lineTo(-pw + 0.04, ph);
      packShape.quadraticCurveTo(-pw, ph, -pw, ph - 0.04);
      packShape.lineTo(-pw, 0.03);
      packShape.quadraticCurveTo(-pw, 0, -pw + 0.03, 0);

      const packGeo = trackGeo(
        new THREE.ExtrudeGeometry(packShape, {
          depth: 0.095,
          bevelEnabled: true,
          bevelSize: 0.016,
          bevelThickness: 0.016,
          bevelSegments: 2,
        })
      );
      const pack = new THREE.Mesh(packGeo, packMat);
      pack.position.set(0, -0.02 * hScale, -chestW * chestDepthScale - 0.115);
      pack.castShadow = true;
      chest.add(pack);
    }

    // Neck & Sculpted Head
    const neck = new THREE.Group();
    neck.position.set(0, 0.285 * hScale, 0);
    chest.add(neck);

    const neckGeo = trackGeo(
      new THREE.CylinderGeometry(isFemale ? 0.046 : 0.056, isFemale ? 0.052 : 0.064, 0.095 * hScale, 14)
    );
    const neckMesh = new THREE.Mesh(neckGeo, skinMat);
    neckMesh.position.y = 0.038 * hScale;
    neckMesh.castShadow = true;
    neck.add(neckMesh);

    const head = new THREE.Group();
    head.position.set(0, 0.08 * hScale, 0.005);
    neck.add(head);

    // Sculpted anatomical cranium & jaw (slightly softer & narrower for Female)
    const headGeo = trackGeo(
      makeLatheSegment([
        [0.004, 0.0],
        [isFemale ? 0.044 : 0.054, 0.014],
        [isFemale ? 0.068 : 0.075, 0.048],
        [isFemale ? 0.08 : 0.086, 0.105],
        [isFemale ? 0.084 : 0.089, 0.155],
        [isFemale ? 0.072 : 0.076, 0.205],
        [0.042, 0.232],
        [0.002, 0.24],
      ], 20)
    );
    const cranium = new THREE.Mesh(headGeo, skinMat);
    cranium.scale.set(0.95, 1.0, 1.08);
    cranium.castShadow = true;
    head.add(cranium);

    // Nose bridge
    const nose = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.014, 0.042, 8)),
      skinMat
    );
    nose.rotation.x = Math.PI * 0.44;
    nose.position.set(0, 0.104, 0.093);
    head.add(nose);

    // Eyes (sclera + dark iris) & eyebrows
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.012, 10, 8));
    const irisGeo = trackGeo(new THREE.SphereGeometry(0.007, 8, 8));
    const browGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.007, 0.012));
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(eyeGeo, eyeWhiteMat);
      eye.position.set(sx * 0.029, 0.125, 0.078);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.set(sx * 0.029, 0.125, 0.087);
      const brow = new THREE.Mesh(browGeo, hairMat);
      brow.position.set(sx * 0.03, 0.142, 0.084);
      brow.rotation.z = sx * -0.06;
      head.add(eye, iris, brow);

      // Ears
      const ear = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.018, 8, 8)), skinMat);
      ear.scale.set(0.45, 1.15, 0.72);
      ear.position.set(sx * 0.08, 0.112, -0.005);
      head.add(ear);
    }

    // Subtle mouth / lips
    const lips = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.009, 0.014)), lipMat);
    lips.position.set(0, 0.062, 0.082);
    head.add(lips);

    // Hair / Helmet / Beanie tailored to Male vs Female
    if (pal.hasHelmet) {
      const helm = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.106, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
        vestMat
      );
      helm.scale.set(0.98, 0.96, 1.1);
      helm.position.set(0, 0.142, -0.004);
      helm.castShadow = true;
      head.add(helm);
      const brim = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.098, 0.012, 8, 20)),
        accentMat
      );
      brim.rotation.x = Math.PI / 2 - 0.1;
      brim.position.set(0, 0.132, 0.004);
      head.add(brim);
      // Chinstrap
      const strap = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.072, 0.006, 6, 16, Math.PI)), beltMat);
      strap.rotation.z = Math.PI;
      strap.position.set(0, 0.075, 0.01);
      head.add(strap);
    } else if (pal.hasBeanie) {
      const beanie = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.098, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6)),
        accentMat
      );
      beanie.scale.set(0.97, 1.0, 1.08);
      beanie.position.set(0, 0.148, -0.006);
      head.add(beanie);
      const cuff = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.092, 0.016, 8, 20)), topMat);
      cuff.rotation.x = Math.PI / 2 - 0.12;
      cuff.position.set(0, 0.148, -0.005);
      head.add(cuff);
    }

    // Natural Hair (always shows underneath or around brim for Female)
    if (isFemale) {
      const crown = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.092, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58)),
        hairMat
      );
      crown.scale.set(0.99, 1.02, 1.12);
      crown.position.set(0, 0.142, -0.01);
      crown.castShadow = true;
      head.add(crown);

      // Shoulder-length side curtains framing face
      const sideHairGeo = trackGeo(
        makeLatheSegment([
          [0.018, -0.11],
          [0.028, -0.04],
          [0.032, 0.03],
          [0.022, 0.08],
        ], 10)
      );
      for (const sx of [-1, 1]) {
        const sh = new THREE.Mesh(sideHairGeo, hairMat);
        sh.position.set(sx * 0.068, 0.095, -0.015);
        sh.scale.set(0.85, 1.0, 1.35);
        head.add(sh);
      }

      // Sculpted ponytail flowing down behind neck
      const pony = new THREE.Mesh(
        trackGeo(
          makeLatheSegment([
            [0.014, -0.22],
            [0.032, -0.14],
            [0.036, -0.06],
            [0.026, 0.0],
          ], 12)
        ),
        hairMat
      );
      pony.position.set(0, 0.105, -0.115);
      pony.rotation.x = 0.28;
      pony.castShadow = true;
      head.add(pony);
    } else if (!pal.hasHelmet && !pal.hasBeanie) {
      // Male short tapered crop
      const cap = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.092, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)),
        hairMat
      );
      cap.scale.set(0.98, 1.0, 1.1);
      cap.position.set(0, 0.145, -0.006);
      cap.castShadow = true;
      head.add(cap);
      const fringe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.028, 0.04)), hairMat);
      fringe.position.set(0, 0.188, 0.072);
      fringe.rotation.x = -0.25;
      head.add(fringe);
    }

    // --- Arms Builder (Shoulder -> Upper Arm -> Elbow -> Forearm -> Sculpted Hand) ---
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * shoulderW, 0.225 * hScale, 0);
      chest.add(shoulder);

      const deltoid = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.056 * limbScale, 12, 10)),
        topMat
      );
      deltoid.castShadow = true;
      shoulder.add(deltoid);

      const upperLen = 0.29 * hScale;
      const upperGeo = trackGeo(
        makeLatheSegment([
          [0.042 * limbScale, -upperLen],
          [0.048 * limbScale, -upperLen * 0.55],
          [0.052 * limbScale, 0.0],
        ], 12)
      );
      const upper = new THREE.Mesh(upperGeo, topMat);
      upper.castShadow = true;
      shoulder.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -upperLen, 0);
      shoulder.add(elbow);

      const foreLen = 0.26 * hScale;
      const sleeveMat = pal.isJacket ? topMat : skinMat;
      const foreGeo = trackGeo(
        makeLatheSegment([
          [0.03 * limbScale, -foreLen],
          [0.037 * limbScale, -foreLen * 0.5],
          [0.041 * limbScale, 0.0],
        ], 12)
      );
      const fore = new THREE.Mesh(foreGeo, sleeveMat);
      fore.castShadow = true;
      elbow.add(fore);

      // Sculpted Hand (palm + curled fingers + thumb)
      const hand = new THREE.Group();
      hand.position.set(0, -foreLen - 0.025, 0);
      const gloveMat = pal.hasHelmet || pal.hasBeanie ? beltMat : skinMat;
      const palm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.072, 0.028)), gloveMat);
      palm.scale.setScalar(limbScale);
      const fingers = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.05, 0.048, 0.022)), gloveMat);
      fingers.position.set(0, -0.048 * limbScale, 0.012);
      fingers.rotation.x = 0.45;
      const thumb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.04, 0.02)), gloveMat);
      thumb.position.set(-side * 0.032 * limbScale, -0.012, 0.016);
      thumb.rotation.z = side * 0.35;
      hand.add(palm, fingers, thumb);
      elbow.add(hand);

      // Mount weapons right inside palm!
      const mount = side === 1 ? rightHandMount : leftHandMount;
      mount.position.set(0, -0.036 * limbScale, 0.028);
      hand.add(mount);

      return { shoulder, elbow };
    };

    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);

    // --- Legs Builder (Hip -> Thigh -> Knee -> Shin -> Ankle -> Laced Boot) ---
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * hipW, -0.03 * hScale, 0);
      pelvis.add(hip);

      const thighLen = hipY - kneeY;
      const thighGeo = trackGeo(
        makeLatheSegment([
          [0.058 * (isFemale ? 0.96 : 1.0), -thighLen],
          [0.074 * (isFemale ? 0.98 : 1.0), -thighLen * 0.55],
          [0.084 * (isFemale ? 1.02 : 1.0), 0.0],
        ], 14)
      );
      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      thigh.castShadow = true;
      thigh.receiveShadow = true;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -thighLen, 0);
      hip.add(knee);

      // Subtle knee pads on Army tactical outfit
      if (pal.hasHelmet) {
        const pad = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 10, 8)), vestMat);
        pad.scale.set(0.95, 1.1, 0.55);
        pad.position.set(0, 0, 0.052);
        knee.add(pad);
      }

      const shinLen = kneeY - ankleY;
      const shinGeo = trackGeo(
        makeLatheSegment([
          [0.044 * limbScale, -shinLen],
          [0.058 * (isFemale ? 0.95 : 1.0), -shinLen * 0.42],
          [0.056 * (isFemale ? 0.95 : 1.0), 0.0],
        ], 14)
      );
      const shin = new THREE.Mesh(shinGeo, pantsMat);
      shin.castShadow = true;
      shin.receiveShadow = true;
      knee.add(shin);

      const ankle = new THREE.Group();
      ankle.position.set(0, -shinLen, 0);
      knee.add(ankle);

      // Boot upper + rounded toe + textured rubber sole resting strictly at y = 0
      const bootUpper = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.048 * limbScale, 0.05 * limbScale, 0.09 * hScale, 12)),
        bootMat
      );
      bootUpper.position.set(0, -0.025 * hScale, 0);
      bootUpper.castShadow = true;
      const bootFoot = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.092 * limbScale, 0.052 * hScale, 0.22 * hScale)),
        bootMat
      );
      bootFoot.position.set(0, -0.056 * hScale, 0.055 * hScale);
      bootFoot.castShadow = true;
      const bootToe = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.046 * limbScale, 10, 8)),
        bootMat
      );
      bootToe.scale.set(1.0, 0.56, 1.05);
      bootToe.position.set(0, -0.058 * hScale, 0.16 * hScale);
      const sole = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.096 * limbScale, 0.018 * hScale, 0.245 * hScale)),
        soleMat
      );
      sole.position.set(0, -ankleY + 0.009 * hScale, 0.058 * hScale);
      ankle.add(bootUpper, bootFoot, bootToe, sole);

      return { hip, knee, ankle };
    };

    const leftLeg = buildLeg(-1);
    const rightLeg = buildLeg(1);

    pivots = {
      pelvis,
      spine,
      chest,
      neck,
      head,
      leftShoulder: leftArm.shoulder,
      leftElbow: leftArm.elbow,
      rightShoulder: rightArm.shoulder,
      rightElbow: rightArm.elbow,
      leftHip: leftLeg.hip,
      leftKnee: leftLeg.knee,
      leftAnkle: leftLeg.ankle,
      rightHip: rightLeg.hip,
      rightKnee: rightLeg.knee,
      rightAnkle: rightLeg.ankle,
    };

    // Snap feet cleanly onto ground plane y = 0
    bodyRoot.position.y = 0;
  };

  buildBody();

  return {
    root,
    rightHandMount,
    leftHandMount,

    setAppearance(opts) {
      const changed =
        (opts.gender && opts.gender !== stateOpts.gender) ||
        (opts.outfit && opts.outfit !== stateOpts.outfit) ||
        (opts.skinColor && opts.skinColor !== stateOpts.skinColor) ||
        (opts.hairColor && opts.hairColor !== stateOpts.hairColor) ||
        (opts.suitColor && opts.suitColor !== stateOpts.suitColor);
      stateOpts = { ...stateOpts, ...opts };
      if (changed && !disposed) {
        buildBody();
      }
    },

    updateAnimation(elapsed, state, dt, weaponKind = 'none') {
      if (!pivots) return;
      const p = pivots;
      const isFemale = stateOpts.gender === 'female';
      const hScale = isFemale ? 0.945 : 1.0;
      const baseHipY = 0.91 * hScale;
      const damp = (cur: number, target: number, rate = 11) =>
        THREE.MathUtils.damp(cur, target, rate, Math.min(0.08, Math.max(0.001, dt)));

      breathPhase += dt * (state === 'sprint' ? 4.2 : 1.8);
      const breath = Math.sin(breathPhase) * 0.015;

      // Default target pose (natural relaxed stance)
      let pelvisY = baseHipY;
      let pelvisRotX = 0;
      let spineRotX = 0;
      let spineRotY = 0;
      let chestRotZ = 0;
      let lHipX = 0;
      let rHipX = 0;
      let lKneeX = 0.04;
      let rKneeX = 0.04;
      let lAnkX = 0;
      let rAnkX = 0;
      let lShX = 0;
      let rShX = 0;
      let lShZ = -0.11;
      let rShZ = 0.11;
      let lElbX = -0.18;
      let rElbX = -0.18;
      let headRotX = 0;

      if (state === 'walk' || state === 'run' || state === 'sprint') {
        const freq = state === 'sprint' ? 11.8 : state === 'run' ? 9.4 : 6.2;
        const amp = state === 'sprint' ? 0.85 : state === 'run' ? 0.65 : 0.42;
        walkCycle += dt * freq;
        const s = Math.sin(walkCycle);
        const c = Math.cos(walkCycle);

        lHipX = s * amp;
        rHipX = -s * amp;
        lKneeX = Math.max(0.06, -c * amp * 1.15);
        rKneeX = Math.max(0.06, c * amp * 1.15);
        lAnkX = -lKneeX * 0.35;
        rAnkX = -rKneeX * 0.35;

        pelvisY = baseHipY - Math.abs(c) * (state === 'sprint' ? 0.055 : 0.032);
        pelvisRotX = state === 'sprint' ? 0.14 : state === 'run' ? 0.08 : 0.03;
        spineRotY = -s * 0.12;
        chestRotZ = isFemale ? s * 0.04 : s * 0.02;

        // Counter-swing arms naturally
        lShX = -s * amp * 0.8;
        rShX = s * amp * 0.8;
        lElbX = state === 'sprint' ? -1.05 : -0.45 - Math.max(0, s * 0.25);
        rElbX = state === 'sprint' ? -1.05 : -0.45 - Math.max(0, -s * 0.25);
      } else if (state === 'crouch') {
        pelvisY = baseHipY * 0.66;
        spineRotX = 0.28;
        lHipX = -0.82;
        rHipX = -0.78;
        lKneeX = 1.42;
        rKneeX = 1.38;
        lAnkX = -0.58;
        rAnkX = -0.58;
        headRotX = -0.22;
        lShX = -0.25;
        rShX = -0.25;
      } else if (state === 'prone') {
        pelvisY = 0.22;
        pelvisRotX = 1.48;
        headRotX = -1.25;
        lHipX = 0.06;
        rHipX = -0.06;
        lKneeX = 0.12;
        rKneeX = 0.12;
        lShX = -1.35;
        rShX = -1.35;
        lElbX = -0.75;
        rElbX = -0.75;
      } else if (state === 'jump') {
        pelvisY = baseHipY + 0.05;
        lHipX = -0.55;
        rHipX = 0.25;
        lKneeX = 0.85;
        rKneeX = 0.45;
        lShX = -0.6;
        rShX = -0.45;
        lShZ = -0.35;
        rShZ = 0.35;
      } else if (state === 'swim') {
        const stroke = Math.sin(elapsed * 4.4);
        const kick = Math.sin(elapsed * 9.5);
        pelvisY = baseHipY - 0.16;
        pelvisRotX = 1.15;
        headRotX = -0.85;
        lHipX = kick * 0.38;
        rHipX = -kick * 0.38;
        lKneeX = 0.25;
        rKneeX = 0.25;
        lShX = -1.6 + stroke * 0.9;
        rShX = -1.6 - stroke * 0.9;
        lElbX = -0.35;
        rElbX = -0.35;
      } else {
        // Idle natural weight shift & breathing
        chestRotZ = Math.sin(elapsed * 0.9) * 0.014;
        lShX = -0.04 + breath * 0.4;
        rShX = -0.04 + breath * 0.4;
      }

      // Natural weapon carry & aiming stance (zero body clipping!)
      if (state === 'aim' || (weaponKind !== 'none' && state !== 'swim' && state !== 'sprint')) {
        if (weaponKind === 'rifle') {
          rShX = state === 'aim' ? -1.42 : -0.78;
          rShZ = 0.14;
          rElbX = state === 'aim' ? -0.26 : -0.65;
          lShX = state === 'aim' ? -1.28 : -0.72;
          lShZ = -0.36;
          lElbX = state === 'aim' ? -0.62 : -0.92;
          if (state === 'aim') {
            spineRotY = -0.18;
            headRotX = 0.04;
          }
        } else if (weaponKind === 'pistol') {
          rShX = state === 'aim' ? -1.45 : -0.45;
          rShZ = 0.05;
          rElbX = state === 'aim' ? -0.14 : -0.55;
          if (state === 'aim') {
            lShX = -1.36;
            lShZ = -0.28;
            lElbX = -0.26;
          }
        } else if (weaponKind === 'knife' && state === 'aim') {
          rShX = -1.05;
          rElbX = -0.65;
        }
      }

      p.pelvis.position.y = damp(p.pelvis.position.y, pelvisY);
      p.pelvis.rotation.x = damp(p.pelvis.rotation.x, pelvisRotX);
      p.spine.rotation.x = damp(p.spine.rotation.x, spineRotX + breath * 0.4);
      p.spine.rotation.y = damp(p.spine.rotation.y, spineRotY);
      p.chest.rotation.z = damp(p.chest.rotation.z, chestRotZ);
      p.head.rotation.x = damp(p.head.rotation.x, headRotX - breath * 0.25);

      p.leftHip.rotation.x = damp(p.leftHip.rotation.x, lHipX);
      p.rightHip.rotation.x = damp(p.rightHip.rotation.x, rHipX);
      p.leftKnee.rotation.x = damp(p.leftKnee.rotation.x, lKneeX);
      p.rightKnee.rotation.x = damp(p.rightKnee.rotation.x, rKneeX);
      p.leftAnkle.rotation.x = damp(p.leftAnkle.rotation.x, lAnkX);
      p.rightAnkle.rotation.x = damp(p.rightAnkle.rotation.x, rAnkX);

      p.leftShoulder.rotation.x = damp(p.leftShoulder.rotation.x, lShX);
      p.leftShoulder.rotation.z = damp(p.leftShoulder.rotation.z, lShZ);
      p.leftElbow.rotation.x = damp(p.leftElbow.rotation.x, lElbX);
      p.rightShoulder.rotation.x = damp(p.rightShoulder.rotation.x, rShX);
      p.rightShoulder.rotation.z = damp(p.rightShoulder.rotation.z, rShZ);
      p.rightElbow.rotation.x = damp(p.rightElbow.rotation.x, rElbX);
    },

    dispose() {
      disposed = true;
      disposeCurrent();
    },
  };
}
