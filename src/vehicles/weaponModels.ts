import * as THREE from 'three';
import type { ScopeId, WeaponId } from '../game/types';

// Detailed beveled 3D weapon models with trigger guards, handguard rails,
// curved magazines, tapered blades, muzzle brakes & multi-element optical scopes.

function makeBeveledBox(w: number, h: number, len: number, bevel = 0.004): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, -h * 0.5);
  s.lineTo(w * 0.5, -h * 0.5);
  s.lineTo(w * 0.5, h * 0.5);
  s.lineTo(-w * 0.5, h * 0.5);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: len,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -len * 0.5);
  return geo;
}

export function createWeaponMesh(weaponId: WeaponId, scope: ScopeId = 'iron'): THREE.Group {
  const g = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1f2328', roughness: 0.36, metalness: 0.82 });
  const gunMetal = new THREE.MeshStandardMaterial({ color: '#383e46', roughness: 0.42, metalness: 0.78 });
  const polymer = new THREE.MeshStandardMaterial({ color: '#27292a', roughness: 0.78, metalness: 0.08 });
  const wood = new THREE.MeshStandardMaterial({ color: '#6e4226', roughness: 0.76, metalness: 0.04 });
  const steel = new THREE.MeshStandardMaterial({ color: '#a8b0b8', roughness: 0.24, metalness: 0.92 });
  const olive = new THREE.MeshStandardMaterial({ color: '#4c573f', roughness: 0.72, metalness: 0.18 });
  const tan = new THREE.MeshStandardMaterial({ color: '#9c8b68', roughness: 0.68, metalness: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#2b7db8',
    roughness: 0.06,
    metalness: 0.2,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.82,
  });

  // Local convention: grip at (0,0,0), barrel pointing along +Z, up along +Y
  if (weaponId === 'knife') {
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.125, 10), polymer);
    handle.rotation.x = Math.PI / 2;
    handle.position.set(0, 0, -0.02);
    const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.018, 10), darkMetal);
    pommel.rotation.x = Math.PI / 2;
    pommel.position.set(0, 0, -0.085);
    const guard = new THREE.Mesh(makeBeveledBox(0.062, 0.016, 0.016, 0.003), darkMetal);
    guard.position.set(0, 0, 0.045);

    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.016);
    bladeShape.lineTo(0.18, -0.014);
    bladeShape.lineTo(0.225, 0.004);
    bladeShape.lineTo(0.175, 0.016);
    bladeShape.lineTo(0, 0.016);
    bladeShape.closePath();
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.005,
      bevelEnabled: true,
      bevelSize: 0.0015,
      bevelThickness: 0.002,
      bevelSegments: 2,
    });
    bladeGeo.rotateY(-Math.PI / 2);
    bladeGeo.translate(0.0025, 0, 0.05);
    const blade = new THREE.Mesh(bladeGeo, steel);
    g.add(handle, pommel, guard, blade);
    return g;
  }

  if (weaponId === 'grenade') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), olive);
    body.scale.set(0.95, 1.24, 0.95);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.026, 10), darkMetal);
    collar.position.y = 0.056;
    const lever = new THREE.Mesh(makeBeveledBox(0.012, 0.065, 0.008, 0.001), steel);
    lever.position.set(0, 0.036, -0.032);
    lever.rotation.x = 0.22;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.002, 6, 14), steel);
    ring.position.set(0.018, 0.056, 0.014);
    g.add(body, collar, lever, ring);
    return g;
  }

  const isPistol = weaponId === 'glock17' || weaponId === 'm9' || weaponId === 'deagle';
  if (isPistol) {
    const slideMat = weaponId === 'deagle' ? steel : darkMetal;
    const slideLen = weaponId === 'deagle' ? 0.25 : 0.195;
    const grip = new THREE.Mesh(makeBeveledBox(0.03, 0.115, 0.042, 0.004), polymer);
    grip.position.set(0, -0.042, -0.022);
    grip.rotation.x = 0.22;

    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI), darkMetal);
    triggerGuard.rotation.z = Math.PI;
    triggerGuard.position.set(0, -0.005, 0.028);

    const frame = new THREE.Mesh(makeBeveledBox(0.031, 0.022, slideLen * 0.96, 0.003), polymer);
    frame.position.set(0, 0.012, slideLen * 0.26);

    const slide = new THREE.Mesh(makeBeveledBox(0.032, 0.036, slideLen, 0.004), slideMat);
    slide.position.set(0, 0.036, slideLen * 0.28);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.055, 10), gunMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.038, slideLen * 0.78 + 0.015);

    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.01), steel);
    frontSight.position.set(0, 0.058, slideLen * 0.72);
    g.add(grip, triggerGuard, frame, slide, barrel, frontSight);

    if (scope === 'red_dot') {
      const optic = new THREE.Mesh(makeBeveledBox(0.028, 0.022, 0.04, 0.002), darkMetal);
      optic.position.set(0, 0.068, 0.015);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.009, 12), glass);
      lens.position.set(0, 0.069, 0.037);
      g.add(optic, lens);
    }
    return g;
  }

  // Rifles / SMG / Shotgun / Sniper
  const isWood = weaponId === 'ak47';
  const isSniper = weaponId === 'awm';
  const isScar = weaponId === 'scar_h';
  const isShotgun = weaponId === 'benelli_m4';
  const bodyLen = isSniper ? 0.56 : weaponId === 'mp5' ? 0.34 : 0.44;
  const barrelLen = isSniper ? 0.56 : weaponId === 'mp5' ? 0.18 : 0.34;
  const bodyMat = isWood ? wood : isScar ? tan : gunMetal;

  const grip = new THREE.Mesh(makeBeveledBox(0.032, 0.125, 0.044, 0.004), polymer);
  grip.position.set(0, -0.052, -0.022);
  grip.rotation.x = 0.24;

  const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 12, Math.PI), darkMetal);
  triggerGuard.rotation.z = Math.PI;
  triggerGuard.position.set(0, -0.006, 0.032);

  const receiver = new THREE.Mesh(makeBeveledBox(0.052, 0.072, bodyLen, 0.006), bodyMat);
  receiver.position.set(0, 0.035, bodyLen * 0.35);

  const topRail = new THREE.Mesh(makeBeveledBox(0.028, 0.014, bodyLen * 0.85, 0.002), darkMetal);
  topRail.position.set(0, 0.076, bodyLen * 0.35);

  const handguard = new THREE.Mesh(
    makeBeveledBox(0.048, 0.058, bodyLen * 0.52, 0.006),
    isWood ? wood : isScar ? tan : polymer
  );
  handguard.position.set(0, 0.034, bodyLen * 0.82);

  const stock = new THREE.Mesh(
    makeBeveledBox(0.04, 0.088, 0.25, 0.006),
    isWood ? wood : isScar ? tan : polymer
  );
  stock.position.set(0, 0.016, -0.185);
  const buttPad = new THREE.Mesh(makeBeveledBox(0.044, 0.105, 0.025, 0.004), polymer);
  buttPad.position.set(0, 0.012, -0.315);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(isSniper ? 0.013 : 0.011, isSniper ? 0.016 : 0.012, barrelLen, 10),
    darkMetal
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.044, bodyLen * 0.86 + barrelLen * 0.48);

  const muzzleBrake = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.016, 0.048, 10),
    darkMetal
  );
  muzzleBrake.rotation.x = Math.PI / 2;
  muzzleBrake.position.set(0, 0.044, bodyLen * 0.86 + barrelLen * 0.96);

  const mag = new THREE.Mesh(
    isShotgun
      ? new THREE.CylinderGeometry(0.014, 0.014, 0.26, 8)
      : makeBeveledBox(0.03, 0.17, 0.054, 0.004),
    darkMetal
  );
  if (isShotgun) {
    mag.rotation.x = Math.PI / 2;
    mag.position.set(0, 0.014, bodyLen * 0.85 + 0.06);
  } else {
    mag.position.set(0, -0.065, 0.155);
    mag.rotation.x = isWood ? 0.28 : 0.12;
  }

  g.add(grip, triggerGuard, receiver, topRail, handguard, stock, buttPad, barrel, muzzleBrake, mag);

  // Attachable optical scope mounted cleanly on top Picatinny rail
  if (scope === 'red_dot') {
    const base = new THREE.Mesh(makeBeveledBox(0.034, 0.032, 0.068, 0.003), darkMetal);
    base.position.set(0, 0.098, 0.14);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.013, 14), glass);
    lens.position.set(0, 0.101, 0.176);
    g.add(base, lens);
  } else if (scope === 'acog_4x') {
    const mount = new THREE.Mesh(makeBeveledBox(0.026, 0.026, 0.08, 0.002), darkMetal);
    mount.position.set(0, 0.09, 0.14);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.02, 0.15, 14), darkMetal);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.108, 0.14);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.019, 14), glass);
    lens.position.set(0, 0.108, 0.216);
    g.add(mount, body, lens);
  } else if (scope === 'sniper_8x') {
    const ring1 = new THREE.Mesh(makeBeveledBox(0.03, 0.03, 0.02, 0.002), darkMetal);
    ring1.position.set(0, 0.092, 0.09);
    const ring2 = new THREE.Mesh(makeBeveledBox(0.03, 0.03, 0.02, 0.002), darkMetal);
    ring2.position.set(0, 0.092, 0.21);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.28, 16), darkMetal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.112, 0.16);
    const frontBell = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.075, 16), darkMetal);
    frontBell.rotation.x = Math.PI / 2;
    frontBell.position.set(0, 0.112, 0.315);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 16), glass);
    lens.position.set(0, 0.112, 0.354);
    g.add(ring1, ring2, tube, frontBell, lens);
  }

  return g;
}
