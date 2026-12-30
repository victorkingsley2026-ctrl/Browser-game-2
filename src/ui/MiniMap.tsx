import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AIRPORT_CENTER,
  SEAPORT_CENTER,
  WATER_LEVEL,
  analyticGroundHeightAt,
  crossRoadZ,
  highwayCenterX,
  roadBlendFactor,
} from '../game/terrainMath';
import type { LandmarkKind, MapId, MiniMapSnapshot } from '../game/types';

export interface MiniMapProps {
  data: MiniMapSnapshot;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4.5;

// Cache generated offscreen landscape relief canvases per mapId so map rendering stays instant.
const terrainCanvasCache = new Map<string, string>();

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function sampleBiomeRgb(
  mapId: MapId,
  h: number,
  roadFactor: number,
  slope: number
): [number, number, number] {
  // Deep ocean to shallow turquoise bay
  if (h < WATER_LEVEL) {
    const depth = clamp((WATER_LEVEL - h) / 4.8, 0, 1);
    return [
      lerp(32, 12, depth),
      lerp(122, 54, depth),
      lerp(156, 94, depth),
    ];
  }

  // Coastal wet sand / beach strip
  if (h < WATER_LEVEL + 1.05) {
    const t = clamp((h - WATER_LEVEL) / 1.05, 0, 1);
    return [
      lerp(178, 194, t),
      lerp(158, 174, t),
      lerp(124, 134, t),
    ];
  }

  let r = 80;
  let g = 88;
  let b = 82;

  if (mapId === 'city') {
    const elev = clamp((h - 0.35) / 26, 0, 1);
    const cliff = clamp((slope - 0.3) * 2.2, 0, 1);
    // Urban concrete/parks transitioning into coastal hills
    r = lerp(84, 118, elev);
    g = lerp(90, 122, elev);
    b = lerp(92, 116, elev);
    if (h > 4.5) {
      r = lerp(r, 94, 0.55);
      g = lerp(g, 114, 0.55);
      b = lerp(b, 86, 0.55);
    }
    r = lerp(r, 108, cliff * 0.7);
    g = lerp(g, 104, cliff * 0.7);
    b = lerp(b, 98, cliff * 0.7);
  } else if (mapId === 'village') {
    const elev = clamp((h - 0.6) / 28, 0, 1);
    const cliff = clamp((slope - 0.28) * 2.1, 0, 1);
    r = lerp(68, 106, elev);
    g = lerp(112, 132, elev);
    b = lerp(64, 78, elev);
    if (h > 18) {
      r = lerp(r, 126, clamp((h - 18) / 22, 0, 1));
      g = lerp(g, 122, clamp((h - 18) / 22, 0, 1));
      b = lerp(b, 114, clamp((h - 18) / 22, 0, 1));
    }
    r = lerp(r, 124, cliff * 0.65);
    g = lerp(g, 116, cliff * 0.65);
    b = lerp(b, 104, cliff * 0.65);
  } else if (mapId === 'desert') {
    const elev = clamp((h - 0.7) / 30, 0, 1);
    const cliff = clamp((slope - 0.26) * 2.0, 0, 1);
    r = lerp(196, 178, elev);
    g = lerp(162, 130, elev);
    b = lerp(112, 86, elev);
    r = lerp(r, 142, cliff * 0.7);
    g = lerp(g, 96, cliff * 0.7);
    b = lerp(b, 68, cliff * 0.7);
  } else {
    // snow
    const elev = clamp((h - 0.6) / 38, 0, 1);
    const cliff = clamp((slope - 0.34) * 2.4, 0, 1);
    r = lerp(186, 232, elev);
    g = lerp(198, 240, elev);
    b = lerp(212, 248, elev);
    // Exposed alpine slate on steep cliffs
    r = lerp(r, 94, cliff * 0.85);
    g = lerp(g, 104, cliff * 0.85);
    b = lerp(b, 116, cliff * 0.85);
  }

  // Blend paved asphalt softly into terrain texture
  if (roadFactor > 0.05) {
    const rt = clamp(roadFactor, 0, 1);
    r = lerp(r, 64, rt * 0.78);
    g = lerp(g, 68, rt * 0.78);
    b = lerp(b, 74, rt * 0.78);
  }

  return [r, g, b];
}

function getTerrainReliefDataUrl(mapId: MapId, worldHalfSpan: number): string {
  const key = `${mapId}:${Math.round(worldHalfSpan)}`;
  const cached = terrainCanvasCache.get(key);
  if (cached) return cached;

  const res = 240;
  const canvas = document.createElement('canvas');
  canvas.width = res;
  canvas.height = res;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const img = ctx.createImageData(res, res);
  const data = img.data;
  const cellWorld = (worldHalfSpan * 2) / res;

  // NW directional sun vector (normalized)
  const lx = -0.62;
  const ly = 0.64;
  const lz = -0.45;

  // Precompute heights for clean normal & contour evaluation
  const grid = new Float32Array(res * res);
  for (let py = 0; py < res; py++) {
    const wz = -worldHalfSpan + ((py + 0.5) / res) * worldHalfSpan * 2;
    for (let px = 0; px < res; px++) {
      const wx = -worldHalfSpan + ((px + 0.5) / res) * worldHalfSpan * 2;
      grid[py * res + px] = analyticGroundHeightAt(wx, wz, mapId);
    }
  }

  for (let py = 0; py < res; py++) {
    const wz = -worldHalfSpan + ((py + 0.5) / res) * worldHalfSpan * 2;
    const py0 = Math.max(0, py - 1);
    const py1 = Math.min(res - 1, py + 1);
    for (let px = 0; px < res; px++) {
      const wx = -worldHalfSpan + ((px + 0.5) / res) * worldHalfSpan * 2;
      const px0 = Math.max(0, px - 1);
      const px1 = Math.min(res - 1, px + 1);

      const h = grid[py * res + px];
      const hL = grid[py * res + px0];
      const hR = grid[py * res + px1];
      const hD = grid[py0 * res + px];
      const hU = grid[py1 * res + px];

      const dhdx = (hR - hL) / (2 * cellWorld);
      const dhdz = (hU - hD) / (2 * cellWorld);
      const nx = -dhdx * 1.45;
      const ny = 1;
      const nz = -dhdz * 1.45;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const nnx = nx * invLen;
      const nny = ny * invLen;
      const nnz = nz * invLen;

      const slope = Math.hypot(dhdx, dhdz);
      const roadF = h >= WATER_LEVEL ? roadBlendFactor(wx, wz, mapId) : 0;
      const [br, bg, bb] = sampleBiomeRgb(mapId, h, roadF, slope);

      let shade = 1;
      if (h >= WATER_LEVEL) {
        const ndotl = clamp(nnx * lx + nny * ly + nnz * lz, 0, 1);
        shade = 0.62 + ndotl * 0.58;
        // Subtle topographic contour lines every 6m above ground
        const cBand = Math.abs((((h + 0.2) % 6) + 6) % 6 - 3);
        if (h > 2.5 && cBand > 2.84) {
          shade *= 0.86;
        }
      } else {
        // Soft water wave shimmer & coastline highlight
        const nearShore = clamp(1 - Math.abs(WATER_LEVEL - h) / 0.7, 0, 1);
        const ripple = Math.sin(wx * 0.14 + wz * 0.1) * 0.035;
        shade = 0.94 + ripple + nearShore * 0.18;
      }

      const idx = (py * res + px) * 4;
      data[idx] = clamp(Math.round(br * shade), 0, 255);
      data[idx + 1] = clamp(Math.round(bg * shade), 0, 255);
      data[idx + 2] = clamp(Math.round(bb * shade), 0, 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  // Subtle city grid footprint accents so the landscape looks unmistakably readable
  if (mapId === 'city') {
    ctx.fillStyle = 'rgba(42, 48, 56, 0.45)';
    const blocks = [-48, -22, 24, 50];
    for (const bx of blocks) {
      for (let bz = -110; bz <= 110; bz += 32) {
        const cx = ((bx + worldHalfSpan) / (worldHalfSpan * 2)) * res;
        const cy = ((bz + worldHalfSpan) / (worldHalfSpan * 2)) * res;
        ctx.fillRect(cx - 3.5, cy - 3.5, 7, 7);
      }
    }
  }

  const url = canvas.toDataURL('image/png');
  terrainCanvasCache.set(key, url);
  return url;
}

function landmarkColor(kind: LandmarkKind): string {
  switch (kind) {
    case 'airport':
      return '#38bdf8';
    case 'seaport':
      return '#06b6d4';
    case 'garage':
      return '#f59e0b';
    case 'store':
      return '#ef4444';
    case 'hospital':
      return '#10b981';
    case 'house':
      return '#4ade80';
    default:
      return '#e2e8f0';
  }
}

export function MiniMap({ data }: MiniMapProps) {
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 }); // world-unit offset from center

  const pinchRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(null);

  const worldHalfSpan = Math.max(240, data.playableRadius * 1.18);
  const terrainUrl = useMemo(
    () => getTerrainReliefDataUrl(data.mapId, worldHalfSpan),
    [data.mapId, worldHalfSpan]
  );

  // Reset pan if user zooms all the way back out
  useEffect(() => {
    if (zoom <= 1.01 && (pan.x !== 0 || pan.y !== 0)) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom, pan.x, pan.y]);

  const size = expanded ? 336 : 128;
  const half = size / 2;
  const baseRange = expanded ? worldHalfSpan : 175;
  const range = expanded ? baseRange / zoom : baseRange;
  const centerX = expanded ? pan.x : data.playerX;
  const centerZ = expanded ? pan.y : data.playerZ;

  const clampPan = (px: number, pz: number, z: number) => {
    const maxOffset = Math.max(0, worldHalfSpan - baseRange / z);
    return {
      x: clamp(px, -maxOffset, maxOffset),
      y: clamp(pz, -maxOffset, maxOffset),
    };
  };

  const toMap = (wx: number, wz: number) => ({
    x: half + ((wx - centerX) / range) * half,
    y: half + ((wz - centerZ) / range) * half,
  });

  // Compute screen-space rect for the cached terrain relief image inside the SVG
  const topLeftImg = toMap(-worldHalfSpan, -worldHalfSpan);
  const botRightImg = toMap(worldHalfSpan, worldHalfSpan);
  const imgW = botRightImg.x - topLeftImg.x;
  const imgH = botRightImg.y - topLeftImg.y;

  const highwayPath = useMemo(() => {
    const pts: string[] = [];
    for (let z = -340; z <= 320; z += 20) {
      const p = toMap(highwayCenterX(z, data.mapId), z);
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.mapId, centerX, centerZ, range, expanded]);

  const crossPath = useMemo(() => {
    const pts: string[] = [];
    for (let x = -88; x <= 205; x += 18) {
      const p = toMap(x, crossRoadZ(x, data.mapId));
      pts.push(`${pts.length === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return pts.join(' ');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.mapId, centerX, centerZ, range, expanded]);

  const adjustZoom = (nextZoom: number) => {
    const clamped = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
    setZoom(clamped);
    setPan((prev) => clampPan(prev.x, prev.y, clamped));
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!expanded) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { dist: Math.max(12, Math.hypot(dx, dy)), startZoom: zoom };
      dragRef.current = null;
    } else if (e.touches.length === 1) {
      dragRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!expanded) return;
    if (e.touches.length === 2 && pinchRef.current) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.max(12, Math.hypot(dx, dy));
      const nextZoom = clamp(
        pinchRef.current.startZoom * (dist / pinchRef.current.dist),
        MIN_ZOOM,
        MAX_ZOOM
      );
      setZoom(nextZoom);
      setPan((prev) => clampPan(prev.x, prev.y, nextZoom));
    } else if (e.touches.length === 1 && dragRef.current && zoom > 1.02) {
      e.preventDefault();
      const worldPerPx = (range * 2) / size;
      const dx = e.touches[0].clientX - dragRef.current.x;
      const dy = e.touches[0].clientY - dragRef.current.y;
      setPan(
        clampPan(
          dragRef.current.startPanX - dx * worldPerPx,
          dragRef.current.startPanY - dy * worldPerPx,
          zoom
        )
      );
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    dragRef.current = null;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!expanded || zoom <= 1.02) return;
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!expanded || !dragRef.current || zoom <= 1.02) return;
    const worldPerPx = (range * 2) / size;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setPan(
      clampPan(
        dragRef.current.startPanX - dx * worldPerPx,
        dragRef.current.startPanY - dy * worldPerPx,
        zoom
      )
    );
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!expanded) return;
    e.preventDefault();
    adjustZoom(zoom * (e.deltaY < 0 ? 1.18 : 0.85));
  };

  const ap = toMap(AIRPORT_CENTER.x, AIRPORT_CENTER.z);
  const sp = toMap(SEAPORT_CENTER.x, SEAPORT_CENTER.z);
  const playerPt = toMap(data.playerX, data.playerZ);
  const pxScale = expanded ? zoom * 0.72 + 0.28 : 1;

  const renderSvg = () => (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block select-none">
      <defs>
        <clipPath id={expanded ? 'mm-clip-lg' : 'mm-clip-sm'}>
          <rect x="0" y="0" width={size} height={size} rx="10" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${expanded ? 'mm-clip-lg' : 'mm-clip-sm'})`}>
        {/* Ocean backdrop beyond sampled bounds */}
        <rect x="0" y="0" width={size} height={size} fill="#104e68" />

        {/* Real terrain elevation, hillshading, contours & coastline */}
        {terrainUrl && (
          <image
            href={terrainUrl}
            x={topLeftImg.x}
            y={topLeftImg.y}
            width={Math.max(1, imgW)}
            height={Math.max(1, imgH)}
            preserveAspectRatio="none"
          />
        )}

        {/* Airport Runway Strip */}
        <rect
          x={ap.x - (expanded ? 6 * pxScale : 4)}
          y={ap.y - (expanded ? 28 * pxScale : 19)}
          width={expanded ? 12 * pxScale : 8}
          height={expanded ? 56 * pxScale : 38}
          fill="#374151"
          stroke="#cbd5e1"
          strokeWidth="0.7"
        />

        {/* Seaport Pier */}
        <rect
          x={sp.x - (expanded ? 16 * pxScale : 11)}
          y={sp.y - (expanded ? 4 * pxScale : 3)}
          width={expanded ? 32 * pxScale : 22}
          height={expanded ? 8 * pxScale : 6}
          fill="#8a7257"
          stroke="#e7d9c5"
          strokeWidth="0.5"
        />

        {/* Highways & Cross-Roads */}
        <path
          d={highwayPath}
          fill="none"
          stroke="#1e293b"
          strokeWidth={expanded ? 4.2 : 3.2}
          opacity="0.75"
        />
        <path
          d={highwayPath}
          fill="none"
          stroke="#cbd5e1"
          strokeWidth={expanded ? 1.8 : 1.3}
          strokeDasharray={expanded ? '5 4' : 'none'}
          opacity="0.85"
        />
        <path
          d={crossPath}
          fill="none"
          stroke="#1e293b"
          strokeWidth={expanded ? 3.2 : 2.3}
          opacity="0.7"
        />

        {/* Compass North marker */}
        <text
          x={size - 12}
          y={14}
          fill="#f8fafc"
          stroke="#0f172a"
          strokeWidth="2"
          paintOrder="stroke"
          fontSize={expanded ? 10 : 7.5}
          fontWeight="800"
          textAnchor="middle"
        >
          N
        </text>

        {/* Bay label */}
        {(() => {
          const bayPt = toMap(-148, 8);
          if (bayPt.x < 8 || bayPt.x > size - 8 || bayPt.y < 12 || bayPt.y > size - 8) return null;
          return (
            <text
              x={bayPt.x}
              y={bayPt.y}
              fill="#bae6fd"
              stroke="#082f49"
              strokeWidth="1.8"
              paintOrder="stroke"
              fontSize={expanded ? 10 : 6.8}
              fontWeight="700"
              textAnchor="middle"
            >
              BAY
            </text>
          );
        })()}

        {/* Landmarks with written names */}
        {data.landmarks.map((lm) => {
          const p = toMap(lm.x, lm.z);
          if (p.x < -14 || p.x > size + 14 || p.y < -14 || p.y > size + 14) return null;
          const col = landmarkColor(lm.kind);
          return (
            <g key={lm.id}>
              <circle
                cx={p.x}
                cy={p.y}
                r={expanded ? 3.6 : 2.5}
                fill={col}
                stroke="#0f172a"
                strokeWidth="0.9"
              />
              <text
                x={p.x}
                y={p.y - (expanded ? 6 : 4.2)}
                fill="#f8fafc"
                stroke="#0f172a"
                strokeWidth="2.2"
                paintOrder="stroke"
                fontSize={expanded ? 9 : 6.1}
                fontWeight="700"
                textAnchor="middle"
              >
                {lm.label}
              </text>
            </g>
          );
        })}

        {/* Fuel Nodes */}
        {data.fuelNodes.map((f) => {
          if (f.collected) return null;
          const p = toMap(f.x, f.z);
          if (p.x < -6 || p.x > size + 6 || p.y < -6 || p.y > size + 6) return null;
          return (
            <rect
              key={f.id}
              x={p.x - 2.3}
              y={p.y - 2.3}
              width={4.6}
              height={4.6}
              fill="#f97316"
              stroke="#0f172a"
              strokeWidth="0.7"
            />
          );
        })}

        {/* Enterable Vehicles */}
        {data.vehicles.map((v) => {
          const p = toMap(v.x, v.z);
          if (p.x < -6 || p.x > size + 6 || p.y < -6 || p.y > size + 6) return null;
          const col =
            v.kind === 'taxi'
              ? '#facc15'
              : v.kind === 'boat' || v.kind === 'ship'
              ? '#22d3ee'
              : v.kind === 'plane' || v.kind === 'jet'
              ? '#e879f9'
              : '#f1f5f9';
          return (
            <circle
              key={v.id}
              cx={p.x}
              cy={p.y}
              r={expanded ? 2.8 : 2}
              fill={col}
              stroke="#0f172a"
              strokeWidth="0.6"
            />
          );
        })}

        {/* Allies, Friendly NPCs & Hostile Raiders */}
        {data.opponents.map((o) => {
          const p = toMap(o.x, o.z);
          if (p.x < -6 || p.x > size + 6 || p.y < -6 || p.y > size + 6) return null;
          const isAlly = o.category === 'teammate';
          const isRaider = o.category === 'raider';
          if (!isAlly && !isRaider && !expanded) return null;
          return (
            <circle
              key={o.id}
              cx={p.x}
              cy={p.y}
              r={isAlly ? (expanded ? 4.3 : 3.2) : isRaider ? (expanded ? 3.2 : 2.3) : 2.7}
              fill={isAlly ? '#10b981' : isRaider ? '#ef4444' : '#38bdf8'}
              stroke={isAlly ? '#ecfdf5' : '#0f172a'}
              strokeWidth={isAlly ? 1.1 : 0.7}
            />
          );
        })}

        {/* Police Interceptor Units */}
        {data.police?.map((cop) => {
          const p = toMap(cop.x, cop.z);
          if (p.x < -8 || p.x > size + 8 || p.y < -8 || p.y > size + 8) return null;
          return (
            <circle
              key={cop.id}
              cx={p.x}
              cy={p.y}
              r={expanded ? 4.2 : 3.2}
              fill="#ef4444"
              stroke="#3b82f6"
              strokeWidth="1.6"
            />
          );
        })}

        {/* Active Mission Objective Beacon */}
        {data.missionTarget && (() => {
          const mp = toMap(data.missionTarget.x, data.missionTarget.z);
          const clampedX = clamp(mp.x, 8, size - 8);
          const clampedY = clamp(mp.y, 8, size - 8);
          const r = expanded ? 7 : 5;
          return (
            <g>
              <polygon
                points={`${clampedX},${clampedY - r} ${clampedX + r},${clampedY} ${clampedX},${clampedY + r} ${clampedX - r},${clampedY}`}
                fill="#facc15"
                stroke="#0f172a"
                strokeWidth="1.2"
              />
              <circle
                cx={clampedX}
                cy={clampedY}
                r={r + 3.2}
                fill="none"
                stroke="#facc15"
                strokeWidth="1.1"
                opacity="0.7"
              />
              {expanded && (
                <text
                  x={clampedX}
                  y={clampedY - r - 5}
                  fill="#fef08a"
                  stroke="#0f172a"
                  strokeWidth="2.4"
                  paintOrder="stroke"
                  fontSize={9}
                  fontWeight="800"
                  textAnchor="middle"
                >
                  {data.missionTarget.label}
                </text>
              )}
            </g>
          );
        })()}

        {/* Player Direction Arrow */}
        <g
          transform={`translate(${playerPt.x.toFixed(1)}, ${playerPt.y.toFixed(1)}) rotate(${(
            (-data.playerYaw * 180) /
            Math.PI
          ).toFixed(1)})`}
        >
          <polygon
            points="0,-6 4.4,4.4 0,2.2 -4.4,4.4"
            fill="#ffffff"
            stroke="#0f172a"
            strokeWidth="1.2"
          />
        </g>
      </g>
    </svg>
  );

  if (expanded) {
    return (
      <div
        className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-3"
        onClick={() => setExpanded(false)}
      >
        <div
          className="rounded-xl border border-stone-500/70 bg-stone-950/95 p-3 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-2 flex items-center justify-between gap-3 text-xs font-bold text-stone-200">
            <div>
              <span className="uppercase tracking-wider text-amber-300">
                {data.mapName} — Landscape Map
              </span>
              <span className="ml-2 text-[10px] font-medium text-stone-400">
                Pinch / scroll to zoom · drag to pan
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="rounded bg-stone-800 px-2.5 py-0.5 text-[10px] hover:bg-stone-700"
            >
              Close
            </button>
          </div>

          <div
            className="relative touch-none overflow-hidden rounded-[10px] border border-stone-600/80"
            style={{ cursor: zoom > 1.02 ? 'grab' : 'default' }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleTouchEnd}
            onMouseLeave={handleTouchEnd}
            onWheel={handleWheel}
          >
            {renderSvg()}

            {/* Zoom Controls */}
            <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-lg border border-stone-500/60 bg-stone-950/90 p-1 shadow-lg">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => adjustZoom(zoom / 1.35)}
                className="h-6 w-6 rounded bg-stone-800 text-xs font-black text-white hover:bg-stone-700"
              >
                −
              </button>
              <span className="min-w-[34px] text-center font-mono text-[10px] font-bold text-amber-300">
                {zoom.toFixed(1)}x
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => adjustZoom(zoom * 1.35)}
                className="h-6 w-6 rounded bg-stone-800 text-xs font-black text-white hover:bg-stone-700"
              >
                +
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                className="ml-0.5 rounded bg-stone-700 px-1.5 py-1 text-[9px] font-bold text-stone-100 hover:bg-stone-600"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-2 text-[9px] font-semibold text-stone-300">
            <span className="text-emerald-400">● Ally</span>
            <span className="text-sky-400">● NPC</span>
            <span className="text-red-400">● Raider</span>
            <span className="text-blue-400">● Police</span>
            <span className="text-yellow-400">● Taxi</span>
            <span className="text-cyan-400">● Boat/Ship</span>
            <span className="text-fuchsia-400">● Plane/Jet</span>
            <span className="text-orange-400">■ Fuel</span>
            <span className="text-yellow-300">◆ Mission</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setExpanded(true);
      }}
      aria-label="Expand map"
      className="pointer-events-auto overflow-hidden rounded-xl border border-white/30 bg-stone-950/80 shadow-lg"
    >
      {renderSvg()}
      <div className="flex items-center justify-between bg-stone-950/90 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-stone-200">
        <span>{data.mapName}</span>
        <span className="text-amber-300">ZOOM</span>
      </div>
    </button>
  );
}
