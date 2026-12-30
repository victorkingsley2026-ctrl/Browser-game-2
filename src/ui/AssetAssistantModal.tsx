import { useEffect, useState } from 'react';
import {
  CURATED_EXTERNAL_SOURCES,
  fetchInstalledAssetRegistry,
  importApprovedAsset,
  parseNaturalLanguageAssetRequest,
  searchFreeAssets,
  type AssetCategory,
  type DiscoveredAsset,
  type InstalledAssetRecord,
  type ParsedAssistantIntent,
  type SourceStatus,
} from '../assets/assetDiscovery';

export interface AssetAssistantModalProps {
  onClose: () => void;
  onSpawnInWorld: (
    localPath: string,
    category: string,
    count: number,
    placement: string
  ) => Promise<number>;
}

const QUICK_PROMPTS = [
  'Add 10 realistic barrels around the desert highway',
  'Find a realistic rock boulder for the canyon',
  'Desert sunset HDRI lighting',
  'Add 12 shrubs around the outpost',
  'Asphalt road PBR texture',
];

function formatKb(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AssetAssistantModal({ onClose, onSpawnInWorld }: AssetAssistantModalProps) {
  const [tab, setTab] = useState<'assistant' | 'library' | 'sources'>('assistant');
  const [prompt, setPrompt] = useState('');
  const [intent, setIntent] = useState<ParsedAssistantIntent | null>(null);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<DiscoveredAsset[]>([]);
  const [sources, setSources] = useState<SourceStatus[]>([]);
  const [installed, setInstalled] = useState<InstalledAssetRecord[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetchInstalledAssetRegistry().then(setInstalled);
  }, []);

  const runSearch = async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const parsed = parseNaturalLanguageAssetRequest(text);
    setIntent(parsed);
    setSearching(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const data = await searchFreeAssets(parsed.query, parsed.type);
      setResults(data.results);
      setSources(data.sources);
      if (data.results.length === 0) {
        setStatusMsg(`No direct CC0 matches for "${parsed.query}" — try broader terms like "rock", "barrel", "crate", "shrub", "sand", or "sunset".`);
      }
    } catch {
      setErrorMsg('Search failed. Check your connection and try again.');
    } finally {
      setSearching(false);
    }
  };

  const handleApproveImport = async (asset: DiscoveredAsset) => {
    const targetCategory: AssetCategory = intent?.category ?? (asset.type === 'hdris' ? 'hdri' : asset.type === 'textures' ? 'textures' : 'environment');
    setBusyId(asset.id);
    setErrorMsg(null);
    setStatusMsg(`Downloading ${asset.name} (${asset.license}) into project...`);
    try {
      const res = await importApprovedAsset(asset, targetCategory);
      setInstalled(res.registry.assets);
      setStatusMsg(`Saved ${res.asset.name} to public${res.asset.localPath}`);
      if (res.asset.format === 'gltf' || res.asset.format === 'glb') {
        const count = intent?.count ?? 4;
        const placement = intent?.placement ?? 'spawn';
        const placed = await onSpawnInWorld(res.asset.localPath, res.asset.category, count, placement);
        setStatusMsg(`Installed ${res.asset.name} & placed ${placed} in world.`);
      }
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSpawnInstalled = async (item: InstalledAssetRecord) => {
    setBusyId(item.id);
    setErrorMsg(null);
    const placed = await onSpawnInWorld(item.localPath, item.category, 6, 'spawn');
    setStatusMsg(`Spawned ${placed} × ${item.name} near you.`);
    setBusyId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-600/80 bg-stone-950/96 text-stone-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-stone-800 px-4 py-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
              AI 3D Asset Assistant &amp; Library
            </h2>
            <p className="text-[10px] text-stone-400">
              Search verified free CC0 3D models, HDRIs &amp; PBR textures and approve imports into your project
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-600 bg-stone-800 px-3 py-1 text-xs font-bold hover:bg-stone-700"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-stone-800 px-4 py-2">
          {([
            ['assistant', 'Asset Assistant'],
            ['library', `Installed (${installed.length})`],
            ['sources', 'Sources & Licences'],
          ] as Array<['assistant' | 'library' | 'sources', string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-wider ${
                tab === id ? 'bg-amber-500 text-stone-950' : 'bg-stone-900 text-stone-300 hover:bg-stone-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {statusMsg && (
            <div className="mb-3 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-[11px] text-emerald-200">
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-950/50 px-3 py-2 text-[11px] text-rose-200">
              {errorMsg}
            </div>
          )}

          {tab === 'assistant' && (
            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runSearch(prompt);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder='e.g. "Add 10 realistic barrels around the desert highway"'
                  className="min-w-0 flex-1 rounded-lg border border-stone-600 bg-stone-900 px-3 py-2 text-xs text-white placeholder:text-stone-500 focus:border-amber-400 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={searching || !prompt.trim()}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black uppercase text-stone-950 hover:bg-amber-400 disabled:bg-stone-800 disabled:text-stone-500"
                >
                  {searching ? 'Searching...' : 'Search'}
                </button>
              </form>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => {
                      setPrompt(qp);
                      void runSearch(qp);
                    }}
                    className="rounded-md border border-stone-700 bg-stone-900 px-2 py-1 text-[9.5px] font-semibold text-stone-300 hover:border-amber-400/60 hover:text-amber-200"
                  >
                    {qp}
                  </button>
                ))}
              </div>

              {intent && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-800 bg-stone-900/70 px-3 py-1.5 text-[10px] text-stone-300">
                  <span>Query: <strong className="text-white">{intent.query}</strong></span>
                  <span>· Type: <strong className="text-amber-300">{intent.type}</strong></span>
                  <span>· Folder: <strong className="text-sky-300">public/models/{intent.category}/</strong></span>
                  {intent.type === 'models' && (
                    <span>· Place: <strong className="text-emerald-300">{intent.count}× {intent.placement}</strong></span>
                  )}
                </div>
              )}

              {sources.length > 0 && (
                <div className="flex flex-wrap gap-2 text-[10px]">
                  {sources.map((s) => (
                    <span
                      key={s.id}
                      className={`rounded px-2 py-0.5 font-bold ${
                        s.status === 'online'
                          ? 'bg-emerald-950 text-emerald-300'
                          : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {s.label}: {s.status === 'online' ? 'Live' : s.note ?? 'Unreachable'}
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {results.map((asset) => {
                  const isInstalled = installed.some((i) => i.id === asset.id);
                  const isBusy = busyId === asset.id;
                  return (
                    <div
                      key={`${asset.source}_${asset.id}`}
                      className="flex gap-2.5 rounded-xl border border-stone-700/80 bg-stone-900/85 p-2.5"
                    >
                      {asset.thumbnailUrl ? (
                        <img
                          src={asset.thumbnailUrl}
                          alt={asset.name}
                          className="h-16 w-16 shrink-0 rounded-lg border border-stone-700 bg-stone-950 object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-stone-950 text-[9px] font-bold uppercase text-stone-500">
                          {asset.format}
                        </div>
                      )}
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div className="truncate text-xs font-black text-white">{asset.name}</div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[9px]">
                            <span className="rounded bg-emerald-950 px-1.5 py-0.5 font-bold text-emerald-300">
                              {asset.license}
                            </span>
                            <span className="rounded bg-stone-800 px-1.5 py-0.5 uppercase text-stone-300">
                              {asset.source} · {asset.format}
                            </span>
                            {asset.polycount > 0 && (
                              <span className="text-stone-400">{asset.polycount.toLocaleString()} tris</span>
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          {asset.installable && import.meta.env.DEV ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleApproveImport(asset)}
                              className="rounded bg-amber-500 px-2.5 py-1 text-[9.5px] font-black uppercase text-stone-950 hover:bg-amber-400 disabled:bg-stone-700 disabled:text-stone-400"
                            >
                              {isBusy ? 'Importing...' : isInstalled ? 'Re-Import & Spawn' : 'Approve & Import'}
                            </button>
                          ) : (
                            <a
                              href={asset.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded border border-sky-400/60 bg-sky-950/60 px-2.5 py-1 text-[9.5px] font-bold uppercase text-sky-200 hover:bg-sky-900"
                            >
                              Inspect Source
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'library' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {installed.map((item) => (
                <div
                  key={`${item.category}_${item.id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-700/80 bg-stone-900/85 p-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-black text-white">{item.name}</div>
                    <div className="truncate text-[9px] text-stone-400">
                      {item.localPath} · {formatKb(item.sizeBytes)}
                    </div>
                    <div className="mt-0.5 flex gap-1 text-[8.5px]">
                      <span className="rounded bg-emerald-950 px-1.5 py-0.5 font-bold text-emerald-300">
                        {item.license}
                      </span>
                      <span className="rounded bg-stone-800 px-1.5 py-0.5 uppercase text-stone-300">
                        {item.category}
                      </span>
                    </div>
                  </div>
                  {(item.format === 'gltf' || item.format === 'glb') && (
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void handleSpawnInstalled(item)}
                      className="shrink-0 rounded bg-emerald-600 px-2.5 py-1.5 text-[9.5px] font-black uppercase text-white hover:bg-emerald-500 disabled:bg-stone-700"
                    >
                      {busyId === item.id ? '...' : 'Spawn 6×'}
                    </button>
                  )}
                </div>
              ))}
              {installed.length === 0 && (
                <div className="col-span-full rounded-xl border border-stone-800 bg-stone-900/70 p-6 text-center text-xs text-stone-400">
                  No verified assets recorded in public/models/asset_registry.json yet.
                </div>
              )}
            </div>
          )}

          {tab === 'sources' && (
            <div className="space-y-2">
              {CURATED_EXTERNAL_SOURCES.map((src) => (
                <div
                  key={src.name}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-700/80 bg-stone-900/85 px-3 py-2.5"
                >
                  <div>
                    <div className="text-xs font-black text-white">{src.name}</div>
                    <div className="text-[10px] text-stone-400">{src.note}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-emerald-950 px-2 py-0.5 text-[9px] font-bold text-emerald-300">
                      {src.license}
                    </span>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded border border-stone-600 bg-stone-800 px-2.5 py-1 text-[10px] font-bold text-stone-100 hover:bg-stone-700"
                    >
                      Open
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
