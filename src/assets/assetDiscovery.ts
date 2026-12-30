// Real Free CC0 3D Asset Discovery & Natural-Language Assistant Parser.
// Connects to live CC0 APIs (Poly Haven, 3DAssets.dev) via dev server proxy when running in
// preview, or direct browser CORS-enabled Poly Haven API when deployed statically.

export type AssetCategory =
  | 'cars'
  | 'characters'
  | 'vehicles'
  | 'buildings'
  | 'environment'
  | 'vegetation'
  | 'ships'
  | 'aircraft'
  | 'textures'
  | 'hdri';

export interface DiscoveredAsset {
  id: string;
  name: string;
  source: 'polyhaven' | '3dassets' | 'ambientcg' | 'local';
  license: string;
  type: 'models' | 'hdris' | 'textures';
  format: string;
  polycount: number;
  categories: string[];
  thumbnailUrl: string;
  sourceUrl: string;
  installable: boolean;
}

export interface InstalledAssetRecord {
  id: string;
  name: string;
  category: AssetCategory | string;
  source: string;
  license: string;
  format: string;
  localPath: string;
  sourceUrl: string;
  polycount: number;
  sizeBytes: number;
  downloadedAt: string;
  thumbnailUrl?: string;
}

export interface SourceStatus {
  id: string;
  label: string;
  status: 'online' | 'unreachable';
  note?: string;
}

export interface ParsedAssistantIntent {
  rawPrompt: string;
  query: string;
  type: 'models' | 'hdris' | 'textures';
  category: AssetCategory;
  count: number;
  placement: 'highway' | 'harbour' | 'outpost' | 'spawn' | 'scatter';
}

export const CURATED_EXTERNAL_SOURCES = [
  { name: '3DAssets.dev', url: 'https://3dassets.dev/', license: 'CC0', note: 'Agent-native GLB library & REST API' },
  { name: 'Poly Haven', url: 'https://polyhaven.com/', license: 'CC0', note: 'Live API connected · Models, HDRIs & PBR textures' },
  { name: 'ambientCG', url: 'https://ambientcg.com/', license: 'CC0', note: 'PBR desert, asphalt & rock materials' },
  { name: 'Quaternius', url: 'https://quaternius.com/', license: 'CC0', note: 'Rigged humans, cars & modular city packs' },
  { name: 'Sketchfab CC0', url: 'https://sketchfab.com/features/free-3d-models', license: 'CC0 / CC-BY', note: 'Filter by downloadable + CC0 before use' },
  { name: 'Mint.gg', url: 'https://mint.gg/', license: 'Check per asset', note: 'Community 3D game assets' },
];

export function parseNaturalLanguageAssetRequest(prompt: string): ParsedAssistantIntent {
  const lower = prompt.toLowerCase().trim();

  // Extract requested spawn count (e.g. "add 30 realistic palm trees")
  const countMatch = lower.match(/\b(\d{1,3})\b/);
  const count = countMatch ? Math.max(1, Math.min(40, Number(countMatch[1]))) : 6;

  // Placement hint
  let placement: ParsedAssistantIntent['placement'] = 'spawn';
  if (/highway|road|street/.test(lower)) placement = 'highway';
  else if (/harbour|harbor|ocean|water|coast|port|sea|lake|river/.test(lower)) placement = 'harbour';
  else if (/outpost|base|camp|military/.test(lower)) placement = 'outpost';
  else if (/around|across|desert|scatter|forest/.test(lower)) placement = 'scatter';

  // Type & category detection
  let type: ParsedAssistantIntent['type'] = 'models';
  let category: AssetCategory = 'environment';
  if (/hdri|sky|sunset|sunrise|dusk|dawn|night sky|lighting/.test(lower)) {
    type = 'hdris';
    category = 'hdri';
  } else if (/texture|material|asphalt|sand floor|pbr|ground|roughness/.test(lower)) {
    type = 'textures';
    category = 'textures';
  } else if (/palm|tree|shrub|bush|grass|fern|plant|cactus|forest|vegetation/.test(lower)) {
    category = 'vegetation';
  } else if (/ship|boat|yacht|cargo|ferry|harbour/.test(lower)) {
    category = 'ships';
  } else if (/jet|plane|helicopter|aircraft|chopper/.test(lower)) {
    category = 'aircraft';
  } else if (/police|npc|human|character|pedestrian|soldier|civilian|woman|man/.test(lower)) {
    category = 'characters';
  } else if (/suv|car|sedan|taxi|supercar|truck|van/.test(lower)) {
    category = 'cars';
  } else if (/bike|motorcycle|atv|vehicle|buggy/.test(lower)) {
    category = 'vehicles';
  } else if (/building|house|garage|bridge|station|tower|store/.test(lower)) {
    category = 'buildings';
  }

  // Strip filler words to build a tight API search query
  const stop = new Set([
    'add', 'find', 'get', 'load', 'put', 'place', 'show', 'me', 'a', 'an', 'the',
    'some', 'realistic', 'real', 'free', 'cc0', 'high', 'quality', 'detailed',
    'around', 'near', 'on', 'in', 'to', 'by', 'into', 'for', 'of', 'with', '3d',
    'model', 'models', 'asset', 'assets', 'large', 'big', 'small', 'desert',
  ]);
  const words = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stop.has(w) && !/^\d+$/.test(w));

  const query = words.length > 0 ? words.slice(0, 3).join(' ') : lower;

  return { rawPrompt: prompt, query, type, category, count, placement };
}

export async function fetchInstalledAssetRegistry(): Promise<InstalledAssetRecord[]> {
  if (import.meta.env.DEV) {
    try {
      const res = await fetch('/__assets/registry', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { assets?: InstalledAssetRecord[] };
        return Array.isArray(data.assets) ? data.assets : [];
      }
    } catch {
      // Fallback to static JSON
    }
  }
  try {
    const res = await fetch('/models/asset_registry.json', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { assets?: InstalledAssetRecord[] };
      return Array.isArray(data.assets) ? data.assets : [];
    }
  } catch {
    // Missing registry
  }
  return [];
}

export async function searchFreeAssets(
  query: string,
  type: 'models' | 'hdris' | 'textures'
): Promise<{ results: DiscoveredAsset[]; sources: SourceStatus[] }> {
  // Dev preview uses our server-side proxy so 3DAssets.dev + Poly Haven can be queried cleanly
  if (import.meta.env.DEV) {
    try {
      const params = new URLSearchParams({ q: query, type });
      const res = await fetch(`/__assets/search?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        return (await res.json()) as { results: DiscoveredAsset[]; sources: SourceStatus[] };
      }
    } catch {
      // Fallback to direct CORS Poly Haven call
    }
  }

  // Static / production fallback: Poly Haven API sends Access-Control-Allow-Origin: *
  const results: DiscoveredAsset[] = [];
  const sources: SourceStatus[] = [];
  try {
    const res = await fetch(`https://api.polyhaven.com/assets?t=${encodeURIComponent(type)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Record<
      string,
      { name?: string; categories?: string[]; tags?: string[]; polycount?: number }
    >;
    const tokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
    const matched = Object.entries(data)
      .map(([id, meta]) => {
        const hay = `${id} ${meta.name ?? ''} ${(meta.tags ?? []).join(' ')} ${(meta.categories ?? []).join(' ')}`.toLowerCase();
        const score = tokens.length === 0 ? 1 : tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
        return { id, meta, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || (a.meta.polycount ?? 999999) - (b.meta.polycount ?? 999999))
      .slice(0, 14);

    for (const { id, meta } of matched) {
      results.push({
        id,
        name: meta.name ?? id,
        source: 'polyhaven',
        license: 'CC0 1.0',
        type,
        format: type === 'models' ? 'gltf' : type === 'hdris' ? 'hdr' : 'jpg',
        polycount: meta.polycount ?? 0,
        categories: meta.categories ?? [],
        thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(id)}.png?width=256`,
        sourceUrl: `https://polyhaven.com/a/${encodeURIComponent(id)}`,
        installable: false,
      });
    }
    sources.push({ id: 'polyhaven', label: 'Poly Haven', status: 'online' });
  } catch {
    sources.push({ id: 'polyhaven', label: 'Poly Haven', status: 'unreachable', note: 'Network blocked' });
  }

  return { results, sources };
}

export async function importApprovedAsset(
  asset: DiscoveredAsset,
  category: AssetCategory
): Promise<{ asset: InstalledAssetRecord; registry: { assets: InstalledAssetRecord[] } }> {
  const res = await fetch('/__assets/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: asset.source,
      id: asset.id,
      category,
      type: asset.type,
    }),
  });
  const payload = await res.json().catch(() => ({ error: 'Import request failed.' }));
  if (!res.ok) {
    throw new Error((payload as { error?: string }).error || `Import failed (HTTP ${res.status}).`);
  }
  return payload as { asset: InstalledAssetRecord; registry: { assets: InstalledAssetRecord[] } };
}
