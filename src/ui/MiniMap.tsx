import { Maximize2, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import {
  CROSSROAD_X_MAX,
  CROSSROAD_X_MIN,
  HIGHWAY_Z_MAX,
  HIGHWAY_Z_MIN,
  PLAYABLE_RADIUS,
} from '../game/constants';
import { crossRoadZ, highwayCenterX } from '../game/terrainMath';
import type { MiniMapSnapshot } from '../game/types';

function drawWorldFeatures(
  ctx: CanvasRenderingContext2D,
  mapData: MiniMapSnapshot,
  toScreen: (wx: number, wz: number) => { x: number; y: number },
  scale: number,
  showLabels: boolean
) {
  // Ocean coastline tint on Coastal Run
  if (mapData.hasOcean) {
    const seaEdge = toScreen(-18, 0);
    ctx.fillStyle = 'rgba(29, 120, 158, 0.36)';
    ctx.fillRect(-2000, -2000, seaEdge.x + 2000, 4000);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(seaEdge.x, -2000);
    ctx.lineTo(seaEdge.x, 2000);
    ctx.stroke();
  }

  // Subtle playable boundary ring
  const center = toScreen(0, 0);
  ctx.strokeStyle = 'rgba(218, 178, 128, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(center.x, center.y, (mapData.playableRadius || PLAYABLE_RADIUS) * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Approaching sandstorm zone sweep (south of stormZ)
  if (mapData.hasStorm) {
    const stormTop = toScreen(0, mapData.stormZ);
    ctx.save();
    ctx.fillStyle = 'rgba(214, 78, 34, 0.26)';
    ctx.fillRect(-2000, stormTop.y, 4000, 4000);
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
    ctx.lineWidth = showLabels ? 2.5 : 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(-2000, stormTop.y);
    ctx.lineTo(2000, stormTop.y);
    ctx.stroke();
    ctx.restore();
  }

  // Main North-South Highway for active map
  ctx.strokeStyle = 'rgba(232, 222, 206, 0.65)';
  ctx.lineWidth = Math.max(2.2, (mapData.mapId === 'dead_city' ? 13 : 10) * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = HIGHWAY_Z_MIN; z <= HIGHWAY_Z_MAX; z += 16) {
    const p = toScreen(highwayCenterX(z, mapData.mapId), z);
    if (z === HIGHWAY_Z_MIN) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  // Secondary streets / cross highway
  ctx.strokeStyle = 'rgba(218, 206, 188, 0.52)';
  ctx.lineWidth = Math.max(1.8, 8.2 * scale);
  if (mapData.mapId === 'dead_city') {
    for (const rz of [-125, -20, 95]) {
      const a = toScreen(-245, rz);
      const b = toScreen(245, rz);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (const rx of [-95, 95]) {
      const a = toScreen(rx, -205);
      const b = toScreen(rx, 205);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  } else {
    ctx.beginPath();
    const minX = mapData.mapId === 'coastal_run' ? -4 : CROSSROAD_X_MIN;
    for (let x = minX; x <= CROSSROAD_X_MAX; x += 16) {
      const p = toScreen(x, crossRoadZ(x, mapData.mapId));
      if (x === minX) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Dashed rally route connecting checkpoints
  if (mapData.checkpoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
    ctx.lineWidth = showLabels ? 1.8 : 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    mapData.checkpoints.forEach((cp, i) => {
      const p = toScreen(cp.x, cp.z);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Buildings, petrol stations, settlements, bridges, tunnels & landmarks
  for (const lm of mapData.landmarks) {
    const p = toScreen(lm.x, lm.z);
    if (lm.kind === 'station') {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
      const s = showLabels ? 8 : 5;
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      ctx.strokeStyle = '#f8f1e7';
      ctx.lineWidth = 1;
      ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
    } else if (lm.kind === 'bridge' || lm.kind === 'tunnel') {
      ctx.fillStyle = lm.kind === 'bridge' ? 'rgba(217, 119, 6, 0.78)' : 'rgba(56, 189, 248, 0.76)';
      ctx.fillRect(p.x - (showLabels ? 9 : 6), p.y - 3, showLabels ? 18 : 12, 6);
    } else if (lm.kind === 'settlement' || lm.kind === 'city' || lm.kind === 'farm') {
      ctx.fillStyle =
        lm.kind === 'city'
          ? 'rgba(148, 163, 184, 0.65)'
          : lm.kind === 'farm'
          ? 'rgba(34, 197, 94, 0.72)'
          : 'rgba(180, 152, 122, 0.72)';
      const w = Math.max(showLabels ? 12 : 7, (lm.w ?? 20) * scale);
      const d = Math.max(showLabels ? 9 : 5, (lm.d ?? 16) * scale);
      ctx.fillRect(p.x - w / 2, p.y - d / 2, w, d);
    } else if (lm.kind === 'overpass') {
      ctx.fillStyle = 'rgba(156, 163, 175, 0.75)';
      ctx.fillRect(p.x - (showLabels ? 8 : 5), p.y - 2, showLabels ? 16 : 10, 4);
    }
    if (showLabels) {
      ctx.font = '500 11px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(245, 239, 230, 0.86)';
      ctx.textAlign = 'center';
      ctx.fillText(lm.label, p.x, p.y - 10);
    }
  }

  // Racing checkpoints
  for (const cp of mapData.checkpoints) {
    const p = toScreen(cp.x, cp.z);
    ctx.fillStyle = cp.reached ? '#f59e0b' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(p.x, p.y, showLabels ? 4.5 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hidden Supply Caches (green squares)
  for (const sc of mapData.supplyCaches) {
    if (sc.collected) continue;
    const p = toScreen(sc.x, sc.z);
    const sz = showLabels ? 7 : 4.5;
    ctx.fillStyle = '#34d399';
    ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
  }

  // Fuel Container Mission Objectives (amber diamonds)
  for (const fn of mapData.fuelNodes) {
    if (fn.collected) continue;
    const p = toScreen(fn.x, fn.z);
    const r = showLabels ? 6.5 : 4.5;
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#140e09';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r);
    ctx.lineTo(p.x - r, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Active NPC markers colored & shaped by category
  for (const opp of mapData.opponents) {
    const p = toScreen(opp.x, opp.z);
    const cat = opp.category ?? 'raider';
    if (cat === 'raider') {
      const r = showLabels ? 6 : 4.2;
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#140e09';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r * 0.88, p.y + r * 0.72);
      ctx.lineTo(p.x - r * 0.88, p.y + r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (cat === 'mission') {
      const r = showLabels ? 6 : 4.2;
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#140e09';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r, p.y);
      ctx.lineTo(p.x, p.y + r);
      ctx.lineTo(p.x - r, p.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle =
        cat === 'survivor' ? '#34d399' : cat === 'racer' ? '#22d3ee' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(p.x, p.y, showLabels ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (showLabels && opp.name) {
      ctx.font = '500 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = 'rgba(245, 239, 230, 0.8)';
      ctx.textAlign = 'center';
      ctx.fillText(opp.name, p.x, p.y + 13);
    }
  }

  // Player directional arrow
  const pp = toScreen(mapData.playerX, mapData.playerZ);
  ctx.save();
  ctx.translate(pp.x, pp.y);
  // In screen XZ (+X right, +Z down): heading (+sin(yaw), +cos(yaw))
  const angle = Math.atan2(Math.sin(mapData.playerYaw), -Math.cos(mapData.playerYaw));
  ctx.rotate(angle);
  const s = showLabels ? 9 : 7;
  ctx.fillStyle = '#fff8ee';
  ctx.strokeStyle = '#0e0a07';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(s * 0.68, s * 0.72);
  ctx.lineTo(0, s * 0.35);
  ctx.lineTo(-s * 0.68, s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function CircularMiniMap({
  mapData,
  onExpand,
}: {
  mapData: MiniMapSnapshot;
  onExpand: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 132;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 2;
    const rangeMeters = 195;
    const scale = radius / rangeMeters;

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Warm dark desert radar field
    ctx.fillStyle = 'rgba(18, 13, 10, 0.88)';
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric range rings
    ctx.strokeStyle = 'rgba(245, 239, 230, 0.08)';
    ctx.lineWidth = 1;
    for (const frac of [0.35, 0.7]) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawWorldFeatures(
      ctx,
      mapData,
      (wx, wz) => ({
        x: cx + (wx - mapData.playerX) * scale,
        y: cy + (wz - mapData.playerZ) * scale,
      }),
      scale,
      false
    );

    ctx.restore();

    // North marker tick
    ctx.fillStyle = '#f5efe6';
    ctx.font = '700 9px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 11);
  }, [mapData]);

  return (
    <button
      type="button"
      onClick={onExpand}
      title="Open full world map (M)"
      aria-label="Open full world map"
      className="pointer-events-auto group relative h-[112px] w-[112px] shrink-0 overflow-hidden rounded-full border border-[#f5efe6]/30 transition-colors hover:border-amber-400 sm:h-[132px] sm:w-[132px]"
      style={{ backgroundColor: 'rgba(12, 9, 7, 0.86)' }}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
      <span
        className="absolute bottom-1.5 right-1/2 flex translate-x-1/2 items-center gap-0.5 border border-[#f5efe6]/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-[#e8dfd2] uppercase group-hover:border-amber-400/70 group-hover:text-amber-300"
        style={{ backgroundColor: 'rgba(12, 9, 7, 0.82)' }}
      >
        <Maximize2 className="h-2.5 w-2.5" />
        Map
      </span>
    </button>
  );
}

export function WorldMapModal({
  mapData,
  collected,
  totalFuel,
  suppliesFound,
  totalSupplies,
  onClose,
}: {
  mapData: MiniMapSnapshot;
  collected: number;
  totalFuel: number;
  suppliesFound: number;
  totalSupplies: number;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.clientWidth || 560;
    const h = canvas.clientHeight || 420;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#140f0b';
    ctx.fillRect(0, 0, w, h);

    // Subtle map grid lines
    const cx = w / 2;
    const cy = h / 2;
    const worldSpan = PLAYABLE_RADIUS * 2.25;
    const scale = Math.min(w, h) / worldSpan;

    ctx.strokeStyle = 'rgba(245, 239, 230, 0.05)';
    ctx.lineWidth = 1;
    const step = 100 * scale;
    for (let gx = cx % step; gx < w; gx += step) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let gy = cy % step; gy < h; gy += step) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    drawWorldFeatures(
      ctx,
      mapData,
      (wx, wz) => ({
        x: cx + wx * scale,
        y: cy + wz * scale,
      }),
      scale,
      true
    );

    // Cardinal direction marks
    ctx.fillStyle = 'rgba(245, 239, 230, 0.6)';
    ctx.font = '700 12px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 18);
    ctx.fillText('S', cx, h - 10);
    ctx.textAlign = 'left';
    ctx.fillText('W', 10, cy + 4);
    ctx.textAlign = 'right';
    ctx.fillText('E', w - 10, cy + 4);
  }, [mapData]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'rgba(9, 7, 5, 0.88)' }}
    >
      <div className="flex h-full max-h-[620px] w-full max-w-3xl flex-col border border-[#f5efe6]/20 bg-[#140f0b]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#f5efe6]/15 px-4 py-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-[0.08em] text-[#f5efe6] uppercase">
              Desert Sector Map
            </h2>
            <p className="text-xs text-[#c8b9a6] tabular-nums">
              Fuel {collected}/{totalFuel} · Supplies {suppliesFound}/{totalSupplies}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close world map"
            className="flex min-h-[40px] items-center gap-1.5 border border-[#f5efe6]/20 px-3 text-xs font-semibold text-[#f5efe6] uppercase transition-colors hover:border-amber-400 hover:text-amber-300"
          >
            <X className="h-4 w-4" />
            Close
          </button>
        </div>

        {/* Map Canvas */}
        <div className="relative flex-1 overflow-hidden">
          <canvas ref={canvasRef} className="h-full w-full block" />
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#f5efe6]/15 px-4 py-2.5 text-[11px] text-[#d6c9b8]">
          <LegendItem swatchClass="bg-amber-400 rotate-45" label="Fuel / Mission" />
          <LegendItem swatchClass="bg-emerald-400 rounded-full" label="Survivor / Supply" />
          <LegendItem swatchClass="bg-red-500" label="Raider / Station" />
          <LegendItem swatchClass="bg-cyan-400 rounded-full" label="Racer / Checkpoint" />
          <LegendItem swatchClass="bg-slate-300 rounded-full" label="Civilian" />
          <LegendItem swatchClass="bg-red-400/70" label="Storm Front" />
        </div>
      </div>
    </div>
  );
}

function LegendItem({ swatchClass, label }: { swatchClass: string; label: string }) {
  return (
    <span className="flex items-center gap-2 whitespace-nowrap">
      <span className={`inline-block h-2.5 w-2.5 ${swatchClass}`} />
      {label}
    </span>
  );
}
