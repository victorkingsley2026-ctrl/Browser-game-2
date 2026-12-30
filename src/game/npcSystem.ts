import * as THREE from 'three';
import { createCharacterModel, type CharacterAppearance, type CharacterRig } from '../vehicles/characterModel';
import { AIRPORT_CENTER, SEAPORT_CENTER, groundHeightAt, isPointInWater } from './terrainMath';
import type {
  CharacterAnimState,
  MapOpponentMarker,
  NpcBubbleHud,
  NpcCategory,
  NpcDialogueState,
  ObstacleCollider,
  OutfitId,
  TeammateHudInfo,
  WeaponId,
  WeatherId,
  WorldMapDef,
} from './types';

// Open-world NPC & Squad Teammate AI system:
//  - Squad teammates + recruitable friendly NPCs positioned around facilities (Garage, Med Station,
//    Seaport, Airport, Town).
//  - Players can Talk to any non-hostile NPC, ask for local info, recruit them into their squad to
//    fight alongside them, issue Follow / Guard orders, dismiss, or heal them.
//  - NPCs visibly react to nearby gunshots, explosions, car horns, and weather changes with head/body
//    turning, flinching/crouching, and floating world-projected speech bubbles.

export interface NpcEntity {
  id: string;
  name: string;
  role: string;
  category: NpcCategory;
  dialogue: string;
  dialogueLines: string[];
  recruitWeapon: WeaponId;
  recruited: boolean;
  order: 'follow' | 'guard';
  guardX: number;
  guardZ: number;
  speechText: string;
  speechTimer: number;
  mood: 'neutral' | 'friendly' | 'alert' | 'scared';
  reactionAnimTimer: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  downed: boolean;
  respawnTimer: number;
  fireCooldown: number;
  alertState: 'patrol' | 'alert' | 'evade' | 'disabled' | 'follow' | 'downed';
  waypoints: Array<{ x: number; z: number }>;
  wpIndex: number;
  waitTimer: number;
  weaponId: WeaponId | null;
  rig: CharacterRig;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

export interface NpcSystem {
  root: THREE.Group;
  npcs: NpcEntity[];
  update: (
    elapsed: number,
    dt: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    playerAlive: boolean,
    playerInVehicle: boolean,
    colliders: ObstacleCollider[],
    onRaiderShot?: (dmg: number, fromName: string) => void
  ) => void;
  applyDamageAtRay: (
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDist: number,
    damage: number
  ) => { hitNpc: NpcEntity; hitPos: THREE.Vector3; defeated: boolean } | null;
  damageRaidersInRadius: (
    x: number,
    z: number,
    radius: number,
    damage: number
  ) => { hits: number; defeated: number };
  stunNearbyRaiders: (x: number, z: number, radius: number) => number;
  healTeammate: (id: string | null, amount: number, playerX: number, playerZ: number) => NpcEntity | null;
  setSquadOutfit: (outfit: OutfitId) => void;
  talkToNpc: (id: string, weather: WeatherId) => NpcDialogueState | null;
  askNpcInfo: (id: string, mapName: string, weather: WeatherId) => string | null;
  recruitNpc: (id: string) => boolean;
  dismissNpc: (id: string) => boolean;
  setNpcOrder: (id: string, order: 'follow' | 'guard') => boolean;
  setAllSquadOrder: (order: 'follow' | 'guard') => number;
  getDialogueState: (id: string, overrideLine?: string) => NpcDialogueState | null;
  notifyWorldEvent: (
    event: 'shot' | 'explosion' | 'horn' | 'weather',
    x: number,
    z: number,
    weather?: WeatherId
  ) => void;
  getSpeechBubbles: (camera: THREE.Camera) => NpcBubbleHud[];
  getTeammates: (
    playerX: number,
    playerZ: number,
    playerYaw: number,
    inVehicle: boolean,
    driverSeat: boolean
  ) => TeammateHudInfo[];
  findNearestInteractable: (x: number, z: number, radius: number) => NpcEntity | null;
  toMapMarkers: () => MapOpponentMarker[];
  resetAll: () => void;
  dispose: () => void;
}

const APPEARANCES: Record<NpcCategory, CharacterAppearance> = {
  teammate: {
    suitColor: '#3f5f48',
    accentColor: '#10b981',
    gearColor: '#252623',
    skinColor: '#c99776',
    hairColor: '#272019',
    modelPath: '/assets/characters/xbot.glb',
    outfit: 'civilian',
  },
  survivor: {
    suitColor: '#3f624e',
    accentColor: '#34d399',
    gearColor: '#292524',
    skinColor: '#c99776',
    hairColor: '#272019',
    modelPath: '/assets/characters/cesium_man.glb',
    outfit: 'desert_nomad',
  },
  raider: {
    suitColor: '#6d2d28',
    accentColor: '#ef4444',
    gearColor: '#1f1d1d',
    skinColor: '#b98362',
    hairColor: '#181412',
    modelPath: '/assets/characters/soldier.glb',
    outfit: 'army',
  },
  civilian: {
    suitColor: '#6b6f78',
    accentColor: '#cbd5e1',
    gearColor: '#3a3835',
    skinColor: '#d4a684',
    hairColor: '#453121',
    modelPath: '/assets/characters/cesium_man.glb',
    outfit: 'street_jacket',
  },
  racer: {
    suitColor: '#1e4a73',
    accentColor: '#22d3ee',
    gearColor: '#1c232b',
    skinColor: '#cfa080',
    hairColor: '#291e16',
    modelPath: '/assets/characters/xbot.glb',
    outfit: 'street_jacket',
  },
  mission: {
    suitColor: '#8c6d36',
    accentColor: '#f59e0b',
    gearColor: '#2b2620',
    skinColor: '#c6916d',
    hairColor: '#2e241b',
    modelPath: '/assets/characters/cesium_man.glb',
    outfit: 'desert_nomad',
  },
  driver: {
    suitColor: '#4c5259',
    accentColor: '#facc15',
    gearColor: '#1f2326',
    skinColor: '#c99776',
    hairColor: '#221c16',
    modelPath: '/assets/characters/cesium_man.glb',
    outfit: 'civilian',
  },
};

function weatherQuip(weather: WeatherId): string {
  switch (weather) {
    case 'rain':
      return 'Roads are slick in this rain — keep your eyes sharp.';
    case 'snow':
      return 'Heavy frost out here. Stay warm and watch the ridge lines.';
    case 'fog':
      return 'Can barely see past the block in this fog. Move slow.';
    case 'sandstorm':
      return 'Dust wall is fierce! Stick close until it clears.';
    case 'overcast':
      return 'Cloud cover is thick today. Good weather for a low-profile push.';
    default:
      return 'Skies are clear right now — ideal time to explore or push out.';
  }
}

export function createNpcSystem(mapDef: WorldMapDef): NpcSystem {
  const root = new THREE.Group();
  const npcs: NpcEntity[] = [];
  const tempProj = new THREE.Vector3();

  const barBgGeo = new THREE.PlaneGeometry(0.92, 0.11);
  const barFillGeo = new THREE.PlaneGeometry(0.86, 0.068);
  const barBgMat = new THREE.MeshBasicMaterial({
    color: '#141210',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  const sp = mapDef.startPos;
  const f0 = mapDef.fuelNodes[0] ?? { x: sp.x + 20, z: sp.z - 40 };
  const f1 = mapDef.fuelNodes[1] ?? f0;
  const f2 = mapDef.fuelNodes[2] ?? f0;
  const c1 = mapDef.checkpoints[1] ?? mapDef.checkpoints[0] ?? { x: sp.x + 15, z: sp.z - 60 };
  const c3 = mapDef.checkpoints[3] ?? mapDef.checkpoints[0] ?? { x: sp.x - 15, z: sp.z - 90 };

  const garageLm = mapDef.landmarks.find((l) => l.kind === 'garage');
  const hospitalLm = mapDef.landmarks.find((l) => l.kind === 'hospital');

  const specs: Array<{
    id: string;
    name: string;
    role: string;
    category: NpcCategory;
    outfit: OutfitId;
    dialogue: string;
    dialogueLines: string[];
    weaponId: WeaponId | null;
    recruitWeapon: WeaponId;
    recruited: boolean;
    waypoints: Array<{ x: number; z: number }>;
  }> = [
    {
      id: 'ally-miller',
      name: 'Miller',
      role: 'Rifleman',
      category: 'teammate',
      outfit: 'civilian',
      dialogue: 'On your wing. Tell me to guard or follow, and hit Heal if I get winged.',
      dialogueLines: [
        'On your wing. Tell me to guard or follow, and hit Heal if I get winged.',
        'Ready for contact. Raiders usually hold the fuel nodes north of town.',
      ],
      weaponId: 'm4a1',
      recruitWeapon: 'm4a1',
      recruited: true,
      waypoints: [
        { x: sp.x - 3.6, z: sp.z + 2.5 },
        { x: sp.x - 4.2, z: sp.z - 6.0 },
      ],
    },
    {
      id: 'ally-carter',
      name: 'Carter',
      role: 'Point Scout',
      category: 'teammate',
      outfit: 'civilian',
      dialogue: 'Watching our flanks. Ready to board any car, boat, or plane with you.',
      dialogueLines: [
        'Watching our flanks. Ready to board any car, boat, or plane with you.',
        'Switch seats inside a car if you want me to take the wheel.',
      ],
      weaponId: 'mp5',
      recruitWeapon: 'mp5',
      recruited: true,
      waypoints: [
        { x: sp.x + 3.6, z: sp.z + 2.8 },
        { x: sp.x + 4.4, z: sp.z - 5.5 },
      ],
    },
    {
      id: 'npc-mission',
      name: 'Warden Reyes',
      role: 'Sector Warden',
      category: 'mission',
      outfit: 'desert_nomad',
      dialogue: 'Garage is east, Weapon Store south-west. Airport is far east and Seaport west.',
      dialogueLines: [
        'Garage is east, Weapon Store south-west. Airport is far east and Seaport west.',
        'Raiders keep sweeping the highways. Recruit locals if you need extra rifles.',
      ],
      weaponId: null,
      recruitWeapon: 'm4a1',
      recruited: false,
      waypoints: [
        { x: sp.x + 9, z: sp.z - 10 },
        { x: sp.x + 12, z: sp.z - 14 },
      ],
    },
    {
      id: 'npc-civilian',
      name: 'Drifter Cole',
      role: 'Street Mercenary',
      category: 'civilian',
      outfit: 'street_jacket',
      dialogue: 'Tired of sitting around. Give the word and I will grab my AK and roll with you.',
      dialogueLines: [
        'Tired of sitting around. Give the word and I will grab my AK and roll with you.',
        'Yellow taxis roam the avenue — pay the fare, bolt, or hijack if you dare.',
      ],
      weaponId: null,
      recruitWeapon: 'ak47',
      recruited: false,
      waypoints: [
        { x: f1.x + 6, z: f1.z + 6 },
        { x: f1.x - 8, z: f1.z - 8 },
      ],
    },
    {
      id: 'npc-mechanic',
      name: 'Tessa',
      role: 'Mechanic',
      category: 'survivor',
      outfit: 'street_jacket',
      dialogue: 'Need someone who knows engines and rifles? Ask me to join your squad.',
      dialogueLines: [
        'Need someone who knows engines and rifles? Ask me to join your squad.',
        'Wet roads cut grip — keep your braking smooth during rain.',
      ],
      weaponId: null,
      recruitWeapon: 'mp5',
      recruited: false,
      waypoints: garageLm
        ? [
            { x: garageLm.x - 4, z: garageLm.z + 5 },
            { x: garageLm.x + 4, z: garageLm.z + 6 },
          ]
        : [
            { x: sp.x + 22, z: sp.z + 6 },
            { x: sp.x + 26, z: sp.z + 2 },
          ],
    },
    {
      id: 'npc-medic',
      name: 'Dr. Lin',
      role: 'Field Medic',
      category: 'survivor',
      outfit: 'medic_vest',
      dialogue: 'I can patch wounds and lay down covering fire. Want me on your team?',
      dialogueLines: [
        'I can patch wounds and lay down covering fire. Want me on your team?',
        'Grab body armor at the store before engaging outpost gunners.',
      ],
      weaponId: null,
      recruitWeapon: 'mp5',
      recruited: false,
      waypoints: hospitalLm
        ? [
            { x: hospitalLm.x + 4, z: hospitalLm.z + 4 },
            { x: hospitalLm.x - 4, z: hospitalLm.z + 5 },
          ]
        : [
            { x: sp.x - 18, z: sp.z - 12 },
            { x: sp.x - 14, z: sp.z - 16 },
          ],
    },
    {
      id: 'npc-pilot',
      name: 'Capt. Vance',
      role: 'Airfield Pilot',
      category: 'racer',
      outfit: 'winter_parka',
      dialogue: 'Runway is clear east of town. Need an extra gun on the ground first?',
      dialogueLines: [
        'Runway is clear east of town. Need an extra gun on the ground first?',
        'High altitude gives you a fast look at where the raiders are dug in.',
      ],
      weaponId: null,
      recruitWeapon: 'm4a1',
      recruited: false,
      waypoints: [
        { x: AIRPORT_CENTER.x - 14, z: AIRPORT_CENTER.z + 10 },
        { x: AIRPORT_CENTER.x - 14, z: AIRPORT_CENTER.z - 8 },
      ],
    },
    {
      id: 'npc-harbor',
      name: 'Harbor Guard Kai',
      role: 'Seaport Guard',
      category: 'survivor',
      outfit: 'army',
      dialogue: 'Boats are moored along the western pier. Say the word and I will fight beside you.',
      dialogueLines: [
        'Boats are moored along the western pier. Say the word and I will fight beside you.',
        'Storms roll in fast over the bay — watch the horizon.',
      ],
      weaponId: null,
      recruitWeapon: 'ak47',
      recruited: false,
      waypoints: [
        { x: SEAPORT_CENTER.x + 12, z: SEAPORT_CENTER.z - 4 },
        { x: SEAPORT_CENTER.x + 12, z: SEAPORT_CENTER.z + 6 },
      ],
    },
    {
      id: 'npc-raider-1',
      name: 'Sector Raider',
      role: 'Hostile',
      category: 'raider',
      outfit: 'army',
      dialogue: 'Hostile raider.',
      dialogueLines: ['Hostile raider.'],
      weaponId: 'ak47',
      recruitWeapon: 'ak47',
      recruited: false,
      waypoints: [
        { x: f0.x + 10, z: f0.z - 18 },
        { x: f0.x - 8, z: f0.z - 26 },
      ],
    },
    {
      id: 'npc-raider-2',
      name: 'Outpost Gunner',
      role: 'Hostile',
      category: 'raider',
      outfit: 'army',
      dialogue: 'Hostile raider.',
      dialogueLines: ['Hostile raider.'],
      weaponId: 'scar_h',
      recruitWeapon: 'scar_h',
      recruited: false,
      waypoints: [
        { x: f2.x + 12, z: f2.z + 8 },
        { x: f2.x - 10, z: f2.z - 10 },
      ],
    },
    {
      id: 'npc-raider-3',
      name: 'Harbor Scout',
      role: 'Hostile',
      category: 'raider',
      outfit: 'army',
      dialogue: 'Hostile raider.',
      dialogueLines: ['Hostile raider.'],
      weaponId: 'mp5',
      recruitWeapon: 'mp5',
      recruited: false,
      waypoints: [
        { x: c1.x + 9, z: c1.z + 6 },
        { x: c3.x - 8, z: c3.z - 8 },
      ],
    },
  ];

  for (const spec of specs) {
    const startWp = spec.waypoints[0];
    const startY = groundHeightAt(startWp.x, startWp.z);
    const isFemaleNpc = /elena|maya|sara|aria|claire|nina|medic|nurse|rosa/i.test(`${spec.id} ${spec.name}`);
    const rig = createCharacterModel({
      ...APPEARANCES[spec.category],
      outfit: spec.outfit,
      gender: isFemaleNpc ? 'female' : 'male',
    });
    rig.root.position.set(startWp.x, startY, startWp.z);
    rig.setEquippedWeapon(spec.weaponId, spec.category === 'raider' ? 'iron' : 'red_dot');

    const fillMat = new THREE.MeshBasicMaterial({
      color:
        spec.category === 'raider'
          ? '#ef4444'
          : spec.recruited
          ? '#10b981'
          : spec.category === 'mission'
          ? '#f59e0b'
          : '#38bdf8',
      side: THREE.DoubleSide,
    });
    const hpBarBg = new THREE.Mesh(barBgGeo, barBgMat);
    hpBarBg.position.set(0, 2.02, 0);
    const hpBarFill = new THREE.Mesh(barFillGeo, fillMat);
    hpBarFill.position.set(0, 2.02, 0.01);
    hpBarBg.visible = spec.recruited;
    hpBarFill.visible = spec.recruited;
    rig.root.add(hpBarBg);
    rig.root.add(hpBarFill);

    root.add(rig.root);

    npcs.push({
      id: spec.id,
      name: spec.name,
      role: spec.role,
      category: spec.category,
      dialogue: spec.dialogue,
      dialogueLines: spec.dialogueLines,
      recruitWeapon: spec.recruitWeapon,
      recruited: spec.recruited,
      order: 'follow',
      guardX: startWp.x,
      guardZ: startWp.z,
      speechText: '',
      speechTimer: 0,
      mood: spec.category === 'raider' ? 'alert' : 'friendly',
      reactionAnimTimer: 0,
      x: startWp.x,
      y: startY,
      z: startWp.z,
      yaw: 0,
      hp: spec.recruited ? 120 : 100,
      maxHp: spec.recruited ? 120 : 100,
      alive: true,
      downed: false,
      respawnTimer: 0,
      fireCooldown: 1.5,
      alertState: spec.recruited ? 'follow' : 'patrol',
      waypoints: spec.waypoints,
      wpIndex: 1 % spec.waypoints.length,
      waitTimer: 0,
      weaponId: spec.weaponId,
      rig,
      hpBarBg,
      hpBarFill,
    });
  }

  const say = (npc: NpcEntity, text: string, duration = 4.2) => {
    npc.speechText = text;
    npc.speechTimer = duration;
  };

  const buildDialogueState = (npc: NpcEntity, overrideLine?: string): NpcDialogueState => ({
    active: true,
    npcId: npc.id,
    name: npc.name,
    role: npc.role,
    category: npc.category,
    hp: Math.round(npc.hp),
    maxHp: npc.maxHp,
    recruited: npc.recruited,
    order: npc.order,
    line: overrideLine ?? npc.speechText ?? npc.dialogue,
    mood: npc.mood,
    needsHeal: npc.downed || npc.hp < npc.maxHp * 0.92,
  });

  return {
    root,
    npcs,
    update(elapsed, dt, playerX, playerZ, playerYaw, playerAlive, playerInVehicle, colliders, onRaiderShot) {
      let allySlot = 0;
      for (const npc of npcs) {
        if (npc.speechTimer > 0) {
          npc.speechTimer = Math.max(0, npc.speechTimer - dt);
          if (npc.speechTimer === 0) npc.speechText = '';
        }
        if (npc.reactionAnimTimer > 0) {
          npc.reactionAnimTimer = Math.max(0, npc.reactionAnimTimer - dt);
        }

        if (!npc.alive) {
          npc.respawnTimer -= dt;
          if (npc.respawnTimer <= 0) {
            const wp = npc.waypoints[0];
            npc.alive = true;
            npc.downed = false;
            npc.hp = npc.maxHp;
            npc.x = wp.x;
            npc.z = wp.z;
            npc.y = groundHeightAt(wp.x, wp.z);
            npc.alertState = npc.recruited ? 'follow' : 'patrol';
            npc.rig.root.visible = true;
            npc.hpBarFill.scale.x = 1;
          }
          continue;
        }

        // Recruited squad allies (original teammates + any recruited NPCs)
        if (npc.recruited) {
          allySlot++;
          if (playerInVehicle && npc.order === 'follow') {
            npc.rig.root.visible = false;
            npc.x = playerX + ((allySlot % 2 === 1 ? -1 : 1) * (1.0 + Math.floor(allySlot / 3) * 0.4));
            npc.z = playerZ;
            npc.yaw = playerYaw;
            continue;
          } else {
            npc.rig.root.visible = true;
          }

          if (npc.downed) {
            npc.alertState = 'downed';
            npc.hpBarBg.visible = true;
            npc.hpBarFill.visible = true;
            npc.hpBarFill.scale.x = Math.max(0.04, npc.hp / npc.maxHp);
            (npc.hpBarFill.material as THREE.MeshBasicMaterial).color.set('#f59e0b');
            npc.rig.updateAnimation(elapsed, 'crouch', dt);
            continue;
          }

          let closestRaider: NpcEntity | null = null;
          let bestRD = 40;
          for (const other of npcs) {
            if (!other.alive || other.category !== 'raider') continue;
            const d = Math.hypot(other.x - npc.x, other.z - npc.z);
            if (d < bestRD) {
              bestRD = d;
              closestRaider = other;
            }
          }

          let animState: CharacterAnimState = 'idle';
          if (npc.order === 'guard') {
            const gx = npc.guardX - npc.x;
            const gz = npc.guardZ - npc.z;
            const gd = Math.hypot(gx, gz);
            if (gd > 1.8) {
              npc.x += (gx / gd) * 4.0 * dt;
              npc.z += (gz / gd) * 4.0 * dt;
              npc.yaw = Math.atan2(gx, gz);
              animState = 'run';
            } else if (closestRaider) {
              npc.yaw = Math.atan2(closestRaider.x - npc.x, closestRaider.z - npc.z);
              animState = 'aim';
            } else if (Math.hypot(playerX - npc.x, playerZ - npc.z) < 10) {
              npc.yaw = Math.atan2(playerX - npc.x, playerZ - npc.z);
            }
          } else {
            // Fan formation behind the player for arbitrarily many recruited allies
            const ring = Math.floor((allySlot - 1) / 2);
            const side = (allySlot % 2 === 1 ? -1 : 1) * (2.9 + ring * 1.4);
            const back = -3.3 - ring * 2.1;
            const targetX = playerX + Math.cos(playerYaw) * side + Math.sin(playerYaw) * back;
            const targetZ = playerZ - Math.sin(playerYaw) * side + Math.cos(playerYaw) * back;
            const toTx = targetX - npc.x;
            const toTz = targetZ - npc.z;
            const distTarget = Math.hypot(toTx, toTz);

            if (distTarget > 32 && !isPointInWater(targetX, targetZ)) {
              npc.x = targetX;
              npc.z = targetZ;
            } else if (distTarget > 2.0) {
              const spd = distTarget > 8 ? 6.4 : 4.3;
              const nx = npc.x + (toTx / distTarget) * spd * dt;
              const nz = npc.z + (toTz / distTarget) * spd * dt;
              let blocked = isPointInWater(nx, nz);
              if (!blocked) {
                for (let i = 0; i < colliders.length; i++) {
                  const c = colliders[i];
                  if (Math.hypot(nx - c.x, nz - c.z) < c.radius + 0.65) {
                    blocked = true;
                    break;
                  }
                }
              }
              if (!blocked) {
                npc.x = nx;
                npc.z = nz;
              }
              npc.yaw = Math.atan2(toTx, toTz);
              animState = distTarget > 8 ? 'sprint' : 'run';
            } else if (closestRaider) {
              npc.yaw = Math.atan2(closestRaider.x - npc.x, closestRaider.z - npc.z);
              animState = 'aim';
            }
          }

          if (closestRaider) {
            npc.fireCooldown -= dt;
            if (npc.fireCooldown <= 0) {
              npc.fireCooldown = 1.6 + Math.random() * 0.7;
              closestRaider.hp = Math.max(0, closestRaider.hp - 13);
              closestRaider.hpBarBg.visible = true;
              closestRaider.hpBarFill.visible = true;
              closestRaider.hpBarFill.scale.x = Math.max(0.02, closestRaider.hp / closestRaider.maxHp);
              if (npc.speechTimer <= 0 && Math.random() < 0.35) {
                say(npc, 'Engaging hostile!', 2.6);
              }
              if (closestRaider.hp <= 0) {
                closestRaider.alive = false;
                closestRaider.respawnTimer = 26;
                closestRaider.rig.root.visible = false;
                say(npc, 'Target down!', 2.8);
              }
            }
          }

          npc.y = groundHeightAt(npc.x, npc.z);
          npc.rig.root.position.set(npc.x, npc.y, npc.z);
          npc.rig.root.rotation.y = npc.yaw;
          npc.rig.updateAnimation(elapsed, animState, dt);
          npc.hpBarBg.visible = true;
          npc.hpBarFill.visible = true;
          npc.hpBarFill.scale.x = Math.max(0.04, npc.hp / npc.maxHp);
          (npc.hpBarFill.material as THREE.MeshBasicMaterial).color.set(
            npc.hp < npc.maxHp * 0.4 ? '#f59e0b' : '#10b981'
          );
          const barYaw = Math.atan2(playerX - npc.x, playerZ - npc.z) - npc.yaw;
          npc.hpBarBg.rotation.y = barYaw;
          npc.hpBarFill.rotation.y = barYaw;
          continue;
        }

        const dxP = playerX - npc.x;
        const dzP = playerZ - npc.z;
        const distP = Math.hypot(dxP, dzP);
        let animState: CharacterAnimState = 'idle';

        if (npc.alertState === 'disabled') {
          npc.waitTimer -= dt;
          if (npc.waitTimer <= 0) npc.alertState = 'patrol';
          npc.rig.updateAnimation(elapsed, 'crouch', dt);
          continue;
        }

        if (npc.category !== 'raider' && npc.reactionAnimTimer > 0) {
          animState = npc.mood === 'scared' ? 'crouch' : 'idle';
          npc.yaw = Math.atan2(dxP, dzP);
        } else if (npc.category === 'raider' && playerAlive && distP < 42) {
          npc.alertState = 'alert';
          npc.yaw = Math.atan2(dxP, dzP);
          animState = 'aim';
          npc.hpBarBg.visible = true;
          npc.hpBarFill.visible = true;

          if (distP > 14 && distP < 38) {
            const moveSpd = 3.2;
            const nx = npc.x + (dxP / distP) * moveSpd * dt;
            const nz = npc.z + (dzP / distP) * moveSpd * dt;
            if (!isPointInWater(nx, nz)) {
              npc.x = nx;
              npc.z = nz;
            }
            animState = 'run';
          }

          npc.fireCooldown -= dt;
          if (npc.fireCooldown <= 0 && distP < 36) {
            npc.fireCooldown = 2.1 + Math.random() * 1.1;
            const liveAllies = npcs.filter((n) => n.recruited && n.alive && !n.downed && !(playerInVehicle && n.order === 'follow'));
            const hitAlly =
              liveAllies.length > 0 && Math.random() < 0.42
                ? liveAllies[Math.floor(Math.random() * liveAllies.length)]
                : null;
            if (hitAlly) {
              hitAlly.hp = Math.max(0, hitAlly.hp - 14);
              if (hitAlly.hp <= 0) {
                hitAlly.hp = 8;
                hitAlly.downed = true;
                hitAlly.alertState = 'downed';
                say(hitAlly, 'I am down! Need a heal!', 4.5);
              }
            } else {
              onRaiderShot?.(6, npc.name);
            }
          }
        } else if (distP < 11 && npc.category !== 'raider') {
          npc.yaw = Math.atan2(dxP, dzP);
          animState = 'idle';
        } else {
          npc.alertState = 'patrol';
          if (npc.category === 'raider') {
            npc.hpBarBg.visible = npc.hp < npc.maxHp;
            npc.hpBarFill.visible = npc.hp < npc.maxHp;
          }

          if (npc.waitTimer > 0) {
            npc.waitTimer -= dt;
            animState = 'idle';
          } else {
            const target = npc.waypoints[npc.wpIndex];
            const dx = target.x - npc.x;
            const dz = target.z - npc.z;
            const d = Math.hypot(dx, dz);
            if (d < 1.8) {
              npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              npc.waitTimer = 1.6 + Math.random() * 2.0;
            } else {
              const spd = npc.category === 'racer' ? 3.8 : 2.1;
              npc.yaw = Math.atan2(dx, dz);
              const nx = npc.x + (dx / d) * spd * dt;
              const nz = npc.z + (dz / d) * spd * dt;
              let blocked = isPointInWater(nx, nz);
              if (!blocked) {
                for (let i = 0; i < colliders.length; i++) {
                  const c = colliders[i];
                  if (Math.hypot(nx - c.x, nz - c.z) < c.radius + 0.7) {
                    blocked = true;
                    break;
                  }
                }
              }
              if (!blocked) {
                npc.x = nx;
                npc.z = nz;
              } else {
                npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
              }
              animState = npc.category === 'racer' ? 'run' : 'walk';
            }
          }
        }

        npc.y = groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, npc.y, npc.z);
        npc.rig.root.rotation.y = npc.yaw;
        npc.rig.updateAnimation(elapsed, animState, dt);
        const barYaw = Math.atan2(playerX - npc.x, playerZ - npc.z) - npc.yaw;
        npc.hpBarBg.rotation.y = barYaw;
        npc.hpBarFill.rotation.y = barYaw;
      }
    },
    applyDamageAtRay(origin, dir, maxDist, damage) {
      let bestNpc: NpcEntity | null = null;
      let bestT = maxDist;
      const toNpc = new THREE.Vector3();

      for (const npc of npcs) {
        if (!npc.alive || npc.category !== 'raider') continue;
        toNpc.set(npc.x - origin.x, npc.y + 1.05 - origin.y, npc.z - origin.z);
        const proj = toNpc.dot(dir);
        if (proj < 0 || proj > bestT) continue;
        const perpSq = toNpc.lengthSq() - proj * proj;
        if (perpSq < 1.15 * 1.15) {
          bestT = proj;
          bestNpc = npc;
        }
      }

      if (!bestNpc) return null;
      bestNpc.hp = Math.max(0, bestNpc.hp - damage);
      bestNpc.alertState = 'alert';
      bestNpc.hpBarBg.visible = true;
      bestNpc.hpBarFill.visible = true;
      bestNpc.hpBarFill.scale.x = Math.max(0.02, bestNpc.hp / bestNpc.maxHp);
      const hitPos = origin.clone().addScaledVector(dir, bestT);
      let defeated = false;
      if (bestNpc.hp <= 0) {
        bestNpc.alive = false;
        bestNpc.respawnTimer = 26;
        bestNpc.rig.root.visible = false;
        defeated = true;
      }
      return { hitNpc: bestNpc, hitPos, defeated };
    },
    damageRaidersInRadius(x, z, radius, damage) {
      let hits = 0;
      let defeated = 0;
      for (const npc of npcs) {
        if (!npc.alive || npc.category !== 'raider') continue;
        const d = Math.hypot(npc.x - x, npc.z - z);
        if (d <= radius) {
          hits++;
          const falloff = Math.max(0.35, 1 - d / radius);
          npc.hp = Math.max(0, npc.hp - damage * falloff);
          npc.hpBarBg.visible = true;
          npc.hpBarFill.visible = true;
          npc.hpBarFill.scale.x = Math.max(0.02, npc.hp / npc.maxHp);
          if (npc.hp <= 0) {
            npc.alive = false;
            npc.respawnTimer = 26;
            npc.rig.root.visible = false;
            defeated++;
          }
        }
      }
      return { hits, defeated };
    },
    stunNearbyRaiders(x, z, radius) {
      let count = 0;
      for (const npc of npcs) {
        if (!npc.alive || npc.category !== 'raider') continue;
        if (Math.hypot(npc.x - x, npc.z - z) < radius) {
          npc.alertState = 'disabled';
          npc.waitTimer = 6.5;
          count++;
        }
      }
      return count;
    },
    healTeammate(id, amount, playerX, playerZ) {
      let best: NpcEntity | null = null;
      let bestScore = Infinity;
      for (const npc of npcs) {
        if (!npc.recruited || !npc.alive) continue;
        if (id && npc.id !== id) continue;
        const d = Math.hypot(npc.x - playerX, npc.z - playerZ);
        const needsHeal = npc.downed || npc.hp < npc.maxHp;
        if (!needsHeal) continue;
        const score = npc.downed ? d * 0.2 : d;
        if (score < bestScore) {
          bestScore = score;
          best = npc;
        }
      }
      if (!best) return null;
      best.hp = Math.min(best.maxHp, best.hp + amount);
      best.downed = false;
      best.alertState = 'follow';
      best.hpBarFill.scale.x = Math.max(0.04, best.hp / best.maxHp);
      (best.hpBarFill.material as THREE.MeshBasicMaterial).color.set('#10b981');
      say(best, 'Thanks! Feeling much better.', 3.4);
      return best;
    },
    setSquadOutfit(outfit) {
      for (const npc of npcs) {
        if (npc.category === 'teammate') {
          npc.rig.setOutfit(outfit);
        }
      }
    },
    talkToNpc(id, weather) {
      const npc = npcs.find((n) => n.id === id && n.alive && n.category !== 'raider');
      if (!npc) return null;
      npc.mood = npc.recruited ? 'friendly' : 'neutral';
      const line =
        npc.speechTimer > 0 && npc.speechText
          ? npc.speechText
          : weather !== 'clear' && Math.random() < 0.35
          ? weatherQuip(weather)
          : npc.dialogue;
      say(npc, line, 4.5);
      return buildDialogueState(npc, line);
    },
    askNpcInfo(id, mapName, weather) {
      const npc = npcs.find((n) => n.id === id);
      if (!npc) return null;
      const line = `${mapName}: ${weatherQuip(weather)} ${npc.dialogueLines[1] ?? npc.dialogue}`;
      npc.mood = 'friendly';
      say(npc, line, 5.2);
      return line;
    },
    recruitNpc(id) {
      const npc = npcs.find((n) => n.id === id && n.alive && n.category !== 'raider');
      if (!npc || npc.recruited) return false;
      npc.recruited = true;
      npc.order = 'follow';
      npc.alertState = 'follow';
      npc.mood = 'friendly';
      npc.maxHp = 120;
      npc.hp = Math.max(npc.hp, 120);
      npc.weaponId = npc.recruitWeapon;
      npc.rig.setEquippedWeapon(npc.weaponId, 'red_dot');
      npc.hpBarBg.visible = true;
      npc.hpBarFill.visible = true;
      (npc.hpBarFill.material as THREE.MeshBasicMaterial).color.set('#10b981');
      npc.hpBarFill.scale.x = 1;
      say(npc, "I'm with you! Let's move!", 4.2);
      return true;
    },
    dismissNpc(id) {
      const npc = npcs.find((n) => n.id === id && n.recruited);
      if (!npc) return false;
      npc.recruited = false;
      npc.order = 'follow';
      npc.alertState = 'patrol';
      npc.hpBarBg.visible = false;
      npc.hpBarFill.visible = false;
      npc.waypoints = [
        { x: npc.x, z: npc.z },
        { x: npc.x + 6, z: npc.z + 4 },
      ];
      npc.wpIndex = 1;
      say(npc, 'Good luck out there. Come find me if you need backup.', 4.0);
      return true;
    },
    setNpcOrder(id, order) {
      const npc = npcs.find((n) => n.id === id && n.recruited);
      if (!npc) return false;
      npc.order = order;
      if (order === 'guard') {
        npc.guardX = npc.x;
        npc.guardZ = npc.z;
        say(npc, 'Holding this position!', 3.2);
      } else {
        say(npc, 'Moving with you!', 3.2);
      }
      return true;
    },
    setAllSquadOrder(order) {
      let count = 0;
      for (const npc of npcs) {
        if (!npc.recruited || !npc.alive) continue;
        npc.order = order;
        if (order === 'guard') {
          npc.guardX = npc.x;
          npc.guardZ = npc.z;
          say(npc, 'Holding ground!', 2.6);
        } else {
          say(npc, 'On your six!', 2.6);
        }
        count++;
      }
      return count;
    },
    getDialogueState(id, overrideLine) {
      const npc = npcs.find((n) => n.id === id && n.alive);
      if (!npc) return null;
      return buildDialogueState(npc, overrideLine);
    },
    notifyWorldEvent(event, x, z, weather) {
      for (const npc of npcs) {
        if (!npc.alive || npc.category === 'raider') continue;
        const d = Math.hypot(npc.x - x, npc.z - z);

        if (event === 'weather' && weather) {
          if (d < 40 && npc.speechTimer <= 0.2) {
            say(npc, weatherQuip(weather), 4.0);
          }
          continue;
        }

        if (event === 'shot' && d < 32) {
          if (npc.recruited) {
            npc.mood = 'alert';
            if (npc.speechTimer <= 0.2 && Math.random() < 0.45) {
              say(npc, 'Shots fired! Covering you!', 2.8);
            }
          } else {
            npc.mood = 'scared';
            npc.reactionAnimTimer = 2.6;
            if (npc.speechTimer <= 0.2) {
              say(npc, 'Whoa! Watch where you aim!', 3.2);
            }
          }
        } else if (event === 'explosion' && d < 46) {
          npc.mood = npc.recruited ? 'alert' : 'scared';
          npc.reactionAnimTimer = 3.2;
          if (npc.speechTimer <= 0.2) {
            say(npc, npc.recruited ? 'Nice blast!' : 'Get down! Explosion!', 3.4);
          }
        } else if (event === 'horn' && d < 24 && !npc.recruited) {
          npc.reactionAnimTimer = 1.6;
          if (npc.speechTimer <= 0.2) {
            say(npc, 'Hey, easy on the horn!', 2.6);
          }
        }
      }
    },
    getSpeechBubbles(camera) {
      const bubbles: NpcBubbleHud[] = [];
      for (const npc of npcs) {
        if (!npc.alive || !npc.speechText || npc.speechTimer <= 0 || !npc.rig.root.visible) continue;
        const dist = camera.position.distanceTo(npc.rig.root.position);
        if (dist > 42) continue;

        tempProj.set(npc.x, npc.y + 2.28, npc.z);
        tempProj.project(camera);
        if (tempProj.z < -1 || tempProj.z > 1) continue;
        const sx = (tempProj.x + 1) * 0.5;
        const sy = (1 - tempProj.y) * 0.5;
        if (sx < 0.04 || sx > 0.96 || sy < 0.06 || sy > 0.92) continue;

        bubbles.push({
          id: npc.id,
          name: npc.name,
          text: npc.speechText,
          screenX: sx,
          screenY: sy,
          category: npc.category,
          opacity: Math.min(1, npc.speechTimer * 1.4),
        });
      }
      return bubbles;
    },
    getTeammates(playerX, playerZ, playerYaw, inVehicle, driverSeat) {
      const list: TeammateHudInfo[] = [];
      let idx = 0;
      for (const npc of npcs) {
        if (!npc.recruited) continue;
        idx++;
        const dx = npc.x - playerX;
        const dz = npc.z - playerZ;
        const dist = Math.hypot(dx, dz);
        const angleToAlly = Math.atan2(dx, dz);
        let rel = ((angleToAlly - playerYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (rel < -Math.PI) rel += Math.PI * 2;
        const deg = (rel * 180) / Math.PI;
        list.push({
          id: npc.id,
          name: npc.name,
          role: npc.role,
          hp: Math.round(npc.hp),
          maxHp: npc.maxHp,
          distance: Math.round(dist),
          bearingDeg: Math.round(deg),
          inPlayerVehicle: inVehicle && npc.order === 'follow',
          drivingPlayerVehicle: inVehicle && !driverSeat && idx === 1 && npc.order === 'follow',
          needsHeal: npc.downed || npc.hp < npc.maxHp * 0.85,
          recruited: npc.recruited,
          order: npc.order,
        });
      }
      return list;
    },
    findNearestInteractable(x, z, radius) {
      let best: NpcEntity | null = null;
      let bestDist = radius;
      for (const npc of npcs) {
        if (!npc.alive || npc.category === 'raider') continue;
        const d = Math.hypot(npc.x - x, npc.z - z);
        if (d < bestDist) {
          bestDist = d;
          best = npc;
        }
      }
      return best;
    },
    toMapMarkers() {
      return npcs
        .filter((n) => n.alive)
        .map((n) => ({
          id: n.id,
          name: n.name,
          category: n.recruited ? 'teammate' : n.category,
          x: n.x,
          z: n.z,
          yaw: n.yaw,
          alertState: n.alertState,
        }));
    },
    resetAll() {
      for (const npc of npcs) {
        const wp = npc.waypoints[0];
        npc.alive = true;
        npc.downed = false;
        npc.hp = npc.maxHp;
        npc.x = wp.x;
        npc.z = wp.z;
        npc.y = groundHeightAt(wp.x, wp.z);
        npc.wpIndex = 1 % npc.waypoints.length;
        npc.order = 'follow';
        npc.speechText = '';
        npc.speechTimer = 0;
        npc.reactionAnimTimer = 0;
        npc.alertState = npc.recruited ? 'follow' : 'patrol';
        npc.hpBarFill.scale.x = 1;
        npc.rig.root.visible = true;
      }
    },
    dispose() {
      for (const npc of npcs) {
        npc.rig.dispose();
        (npc.hpBarFill.material as THREE.Material).dispose();
      }
      barBgGeo.dispose();
      barFillGeo.dispose();
      barBgMat.dispose();
    },
  };
}
