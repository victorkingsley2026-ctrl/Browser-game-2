import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import type {Plugin} from 'vite';
import {defineConfig} from 'vite';

const ALLOWED_CATEGORIES = new Set([
  'cars',
  'characters',
  'vehicles',
  'buildings',
  'environment',
  'vegetation',
  'ships',
  'aircraft',
  'textures',
  'hdri',
]);

const ALLOWED_DOWNLOAD_HOSTS = new Set([
  'api.polyhaven.com',
  'dl.polyhaven.org',
  'cdn.polyhaven.com',
  '3dassets.dev',
  'cdn.3dassets.dev',
]);

const POLY_HEADERS = {'User-Agent': 'DesertOutrunLastFuel/1.0 (https://polyhaven.com)'};
const MAX_ASSET_FILE_BYTES = 25 * 1024 * 1024;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

interface RegistryAsset {
  id: string;
  name: string;
  category: string;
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

interface AssetRegistryFile {
  version: number;
  updatedAt: string;
  assets: RegistryAsset[];
}

function isAllowedRemoteUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function ensureInside(baseDir: string, candidate: string): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(candidate);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Blocked unsafe file path.');
  }
  return resolvedTarget;
}

function devAssetDiscoveryPlugin(): Plugin {
  const publicDir = path.resolve(__dirname, 'public');
  const registryPath = path.join(publicDir, 'models/asset_registry.json');
  let polyCache: Record<string, Record<string, {name?: string; categories?: string[]; tags?: string[]; polycount?: number}>> = {};

  const readRegistry = (): AssetRegistryFile => {
    if (!fs.existsSync(registryPath)) {
      return {version: 1, updatedAt: new Date().toISOString(), assets: []};
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as AssetRegistryFile;
      const assets = Array.isArray(parsed.assets)
        ? parsed.assets.filter((a) => {
            if (!a || typeof a.localPath !== 'string') return false;
            const rel = a.localPath.replace(/^\/+/, '');
            return fs.existsSync(path.join(publicDir, rel));
          })
        : [];
      return {version: 1, updatedAt: parsed.updatedAt || new Date().toISOString(), assets};
    } catch {
      return {version: 1, updatedAt: new Date().toISOString(), assets: []};
    }
  };

  const writeRegistry = (reg: AssetRegistryFile): void => {
    fs.mkdirSync(path.dirname(registryPath), {recursive: true});
    reg.updatedAt = new Date().toISOString();
    fs.writeFileSync(registryPath, JSON.stringify(reg, null, 2), 'utf8');
  };

  const sendJson = (res: import('http').ServerResponse, status: number, body: unknown): void => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(body));
  };

  const fetchSafeBytes = async (url: string): Promise<Buffer> => {
    if (!isAllowedRemoteUrl(url)) {
      throw new Error('Blocked disallowed download host.');
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(url, {headers: POLY_HEADERS, signal: ctrl.signal});
      if (!res.ok) throw new Error(`Download failed (HTTP ${res.status}).`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0) throw new Error('Downloaded file was empty.');
      if (buf.length > MAX_ASSET_FILE_BYTES) throw new Error('File exceeds 25 MB mobile limit.');
      return buf;
    } finally {
      clearTimeout(timer);
    }
  };

  const getPolyHavenIndex = async (type: 'models' | 'hdris' | 'textures') => {
    if (polyCache[type]) return polyCache[type];
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`https://api.polyhaven.com/assets?t=${type}`, {
        headers: POLY_HEADERS,
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`Poly Haven HTTP ${res.status}`);
      const json = (await res.json()) as Record<string, {name?: string; categories?: string[]; tags?: string[]; polycount?: number}>;
      polyCache[type] = json;
      return json;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    name: 'dev-cc0-asset-discovery',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/__assets')) {
          next();
          return;
        }

        const parsedUrl = new URL(req.url, 'http://localhost');
        const pathname = parsedUrl.pathname;

        if (req.method === 'GET' && pathname === '/__assets/registry') {
          sendJson(res, 200, readRegistry());
          return;
        }

        if (req.method === 'GET' && pathname === '/__assets/search') {
          const q = (parsedUrl.searchParams.get('q') ?? '').trim().toLowerCase().slice(0, 100);
          const rawType = parsedUrl.searchParams.get('type') ?? 'models';
          const assetType: 'models' | 'hdris' | 'textures' =
            rawType === 'hdris' || rawType === 'textures' ? rawType : 'models';
          const tokens = q.split(/\s+/).filter((t) => t.length > 1);

          void (async () => {
            const results: Array<{
              id: string;
              name: string;
              source: string;
              license: string;
              type: string;
              format: string;
              polycount: number;
              categories: string[];
              thumbnailUrl: string;
              sourceUrl: string;
              installable: boolean;
            }> = [];
            const sources: Array<{id: string; label: string; status: 'online' | 'unreachable'; note?: string}> = [];

            // 1. Live Poly Haven CC0 API
            try {
              const index = await getPolyHavenIndex(assetType);
              const matched = Object.entries(index)
                .map(([id, meta]) => {
                  const hay = `${id} ${meta.name ?? ''} ${(meta.tags ?? []).join(' ')} ${(meta.categories ?? []).join(' ')}`.toLowerCase();
                  let score = 0;
                  if (tokens.length === 0) score = 1;
                  else {
                    for (const tok of tokens) {
                      if (hay.includes(tok)) score += 1;
                    }
                  }
                  return {id, meta, score};
                })
                .filter((x) => x.score > 0)
                .sort((a, b) => {
                  if (b.score !== a.score) return b.score - a.score;
                  return (a.meta.polycount ?? 999999) - (b.meta.polycount ?? 999999);
                })
                .slice(0, 16);

              for (const {id, meta} of matched) {
                results.push({
                  id,
                  name: meta.name ?? id,
                  source: 'polyhaven',
                  license: 'CC0 1.0',
                  type: assetType,
                  format: assetType === 'models' ? 'gltf' : assetType === 'hdris' ? 'hdr' : 'jpg',
                  polycount: meta.polycount ?? 0,
                  categories: meta.categories ?? [],
                  thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${encodeURIComponent(id)}.png?width=256`,
                  sourceUrl: `https://polyhaven.com/a/${encodeURIComponent(id)}`,
                  installable: true,
                });
              }
              sources.push({id: 'polyhaven', label: 'Poly Haven', status: 'online'});
            } catch {
              sources.push({
                id: 'polyhaven',
                label: 'Poly Haven',
                status: 'unreachable',
                note: 'Could not reach api.polyhaven.com',
              });
            }

            // 2. Live 3DAssets.dev REST API probe (per https://3dassets.dev/api/v1/assets)
            if (assetType === 'models') {
              try {
                const ctrl = new AbortController();
                const timer = setTimeout(() => ctrl.abort(), 3500);
                const apiUrl = `https://3dassets.dev/api/v1/assets?q=${encodeURIComponent(q || 'car')}&limit=8`;
                const r = await fetch(apiUrl, {headers: POLY_HEADERS, signal: ctrl.signal});
                clearTimeout(timer);
                if (r.ok) {
                  const data = (await r.json()) as {assets?: Array<Record<string, unknown>>; items?: Array<Record<string, unknown>>};
                  const list = Array.isArray(data) ? data : data.assets ?? data.items ?? [];
                  for (const item of list.slice(0, 8)) {
                    const slug = String(item.slug ?? item.id ?? '');
                    if (!slug || !SAFE_ID_RE.test(slug)) continue;
                    results.push({
                      id: slug,
                      name: String(item.name ?? item.title ?? slug),
                      source: '3dassets',
                      license: String(item.license ?? 'CC0'),
                      type: 'models',
                      format: 'glb',
                      polycount: Number(item.triangles ?? item.polycount ?? 0),
                      categories: Array.isArray(item.categories) ? item.categories.map(String) : [],
                      thumbnailUrl: typeof item.thumbnail === 'string' ? item.thumbnail : '',
                      sourceUrl: `https://3dassets.dev/assets/${encodeURIComponent(slug)}`,
                      installable: false,
                    });
                  }
                  sources.push({id: '3dassets', label: '3DAssets.dev', status: 'online'});
                } else {
                  sources.push({
                    id: '3dassets',
                    label: '3DAssets.dev',
                    status: 'unreachable',
                    note: `HTTP ${r.status}`,
                  });
                }
              } catch {
                sources.push({
                  id: '3dassets',
                  label: '3DAssets.dev',
                  status: 'unreachable',
                  note: 'Timed out from preview host',
                });
              }
            }

            sendJson(res, 200, {results, sources});
          })();
          return;
        }

        if (req.method === 'POST' && pathname === '/__assets/import') {
          let rawBody = '';
          req.on('data', (chunk: Buffer) => {
            rawBody += chunk.toString('utf8');
            if (rawBody.length > 8192) req.destroy();
          });
          req.on('end', () => {
            void (async () => {
              try {
                const body = JSON.parse(rawBody || '{}') as {
                  source?: string;
                  id?: string;
                  category?: string;
                  type?: string;
                };
                const source = String(body.source ?? '');
                const id = String(body.id ?? '');
                const category = String(body.category ?? 'environment');
                const assetType = String(body.type ?? 'models');

                if (source !== 'polyhaven') {
                  sendJson(res, 400, {error: 'Automatic disk import is currently enabled for verified Poly Haven CC0 assets.'});
                  return;
                }
                if (!SAFE_ID_RE.test(id)) {
                  sendJson(res, 400, {error: 'Invalid asset ID.'});
                  return;
                }
                if (!ALLOWED_CATEGORIES.has(category)) {
                  sendJson(res, 400, {error: 'Invalid target category folder.'});
                  return;
                }

                const infoRes = await fetch(`https://api.polyhaven.com/info/${encodeURIComponent(id)}`, {headers: POLY_HEADERS});
                if (!infoRes.ok) throw new Error('Asset metadata lookup failed.');
                const info = (await infoRes.json()) as {name?: string; polycount?: number};

                const filesRes = await fetch(`https://api.polyhaven.com/files/${encodeURIComponent(id)}`, {headers: POLY_HEADERS});
                if (!filesRes.ok) throw new Error('Asset file manifest lookup failed.');
                const files = (await filesRes.json()) as Record<string, Record<string, Record<string, {url: string; include?: Record<string, {url: string}>}>>>;

                let record: RegistryAsset;
                if (assetType === 'hdris') {
                  const hdrEntry = files.hdri?.['1k']?.hdr;
                  if (!hdrEntry?.url) throw new Error('No 1K .hdr file available for this asset.');
                  const fileName = `${id}_1k.hdr`;
                  const destPath = ensureInside(path.join(publicDir, 'hdri'), path.join(publicDir, 'hdri', fileName));
                  const buf = await fetchSafeBytes(hdrEntry.url);
                  fs.mkdirSync(path.dirname(destPath), {recursive: true});
                  fs.writeFileSync(destPath, buf);
                  record = {
                    id,
                    name: info.name ?? id,
                    category: 'hdri',
                    source: 'polyhaven',
                    license: 'CC0 1.0',
                    format: 'hdr',
                    localPath: `/hdri/${fileName}`,
                    sourceUrl: `https://polyhaven.com/a/${id}`,
                    polycount: 0,
                    sizeBytes: buf.length,
                    downloadedAt: new Date().toISOString(),
                    thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256`,
                  };
                } else if (assetType === 'textures') {
                  const diffEntry = files.Diffuse?.['1k']?.jpg;
                  if (!diffEntry?.url) throw new Error('No 1K diffuse texture available.');
                  const targetDir = ensureInside(path.join(publicDir, 'textures'), path.join(publicDir, 'textures', id));
                  fs.mkdirSync(targetDir, {recursive: true});
                  let totalBytes = 0;
                  const diffName = path.basename(new URL(diffEntry.url).pathname);
                  const diffBuf = await fetchSafeBytes(diffEntry.url);
                  fs.writeFileSync(ensureInside(targetDir, path.join(targetDir, diffName)), diffBuf);
                  totalBytes += diffBuf.length;

                  const norEntry = files.nor_gl?.['1k']?.jpg;
                  if (norEntry?.url) {
                    const nb = await fetchSafeBytes(norEntry.url);
                    fs.writeFileSync(ensureInside(targetDir, path.join(targetDir, path.basename(new URL(norEntry.url).pathname))), nb);
                    totalBytes += nb.length;
                  }
                  const roughEntry = files.Rough?.['1k']?.jpg;
                  if (roughEntry?.url) {
                    const rb = await fetchSafeBytes(roughEntry.url);
                    fs.writeFileSync(ensureInside(targetDir, path.join(targetDir, path.basename(new URL(roughEntry.url).pathname))), rb);
                    totalBytes += rb.length;
                  }
                  record = {
                    id,
                    name: info.name ?? id,
                    category: 'textures',
                    source: 'polyhaven',
                    license: 'CC0 1.0',
                    format: 'jpg',
                    localPath: `/textures/${id}/${diffName}`,
                    sourceUrl: `https://polyhaven.com/a/${id}`,
                    polycount: 0,
                    sizeBytes: totalBytes,
                    downloadedAt: new Date().toISOString(),
                    thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256`,
                  };
                } else {
                  const gltfEntry = files.gltf?.['1k']?.gltf;
                  if (!gltfEntry?.url) throw new Error('No mobile-friendly 1K glTF model available.');
                  const baseModelsCat = path.join(publicDir, 'models', category);
                  const targetDir = ensureInside(baseModelsCat, path.join(baseModelsCat, id));
                  fs.mkdirSync(targetDir, {recursive: true});

                  const mainName = path.basename(new URL(gltfEntry.url).pathname);
                  const mainBuf = await fetchSafeBytes(gltfEntry.url);
                  fs.writeFileSync(ensureInside(targetDir, path.join(targetDir, mainName)), mainBuf);
                  let totalBytes = mainBuf.length;

                  if (gltfEntry.include) {
                    for (const [relKey, inc] of Object.entries(gltfEntry.include)) {
                      const cleanRel = relKey.replace(/^[\\/]+/, '');
                      const dest = ensureInside(targetDir, path.join(targetDir, cleanRel));
                      fs.mkdirSync(path.dirname(dest), {recursive: true});
                      const b = await fetchSafeBytes(inc.url);
                      fs.writeFileSync(dest, b);
                      totalBytes += b.length;
                    }
                  }
                  record = {
                    id,
                    name: info.name ?? id,
                    category,
                    source: 'polyhaven',
                    license: 'CC0 1.0',
                    format: 'gltf',
                    localPath: `/models/${category}/${id}/${mainName}`,
                    sourceUrl: `https://polyhaven.com/a/${id}`,
                    polycount: info.polycount ?? 0,
                    sizeBytes: totalBytes,
                    downloadedAt: new Date().toISOString(),
                    thumbnailUrl: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256`,
                  };
                }

                const reg = readRegistry();
                reg.assets = [record, ...reg.assets.filter((a) => !(a.id === record.id && a.category === record.category))];
                writeRegistry(reg);
                sendJson(res, 200, {asset: record, registry: reg});
              } catch (err) {
                sendJson(res, 400, {error: err instanceof Error ? err.message : 'Asset import failed.'});
              }
            })();
          });
          return;
        }

        sendJson(res, 404, {error: 'Unknown asset endpoint.'});
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      devAssetDiscoveryPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
      exclude: ['jolt-physics'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
