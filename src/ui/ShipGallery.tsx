import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Search, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { FactionId, UnitDef } from '../data/types';
import { PLAYABLE_UNIT_IDS, UNITS } from '../data/units';
import { WEAPONS, getWeaponTag } from '../data/weapons';
import { ShipModelViewer } from '../render3d/ShipModelViewer';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';
import { audio } from '../engine/audio';

export interface ShipGalleryContentProps {
  filter: 'all' | FactionId;
  onFilterChange: (next: 'all' | FactionId) => void;
  selectedId: string;
  onSelectUnit: (unitId: string) => void;
  onOpenFactionDossier?: (faction: FactionId) => void;
}

interface ShipGalleryProps {
  onBack: () => void;
  initialFilter?: 'all' | FactionId;
  initialUnitId?: string;
}

function ShipThumb3D({
  unit,
  priority = false,
  height = 155,
}: {
  unit: UnitDef;
  priority?: boolean;
  height?: number;
}) {
  const [src, setSrc] = useState<string | null>(() => getCachedShipThumbnail(unit.id));

  useEffect(() => {
    const cached = getCachedShipThumbnail(unit.id);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    return subscribeShipThumbnail(unit.id, (url) => setSrc(url), priority);
  }, [unit.id, priority]);

  return (
    <div
      style={{ height: `${height}px` }}
      className="relative w-full bg-[#070d18] overflow-hidden flex items-center justify-center"
      data-thumb-kind="3d"
      data-thumb-loaded={src ? 'true' : 'false'}
    >
      {src ? (
        <img
          src={src}
          alt={`${unit.name} 3D model`}
          draggable={false}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain block transition-opacity duration-200"
        />
      ) : (
        <div className="text-[10px] tracking-wider uppercase text-slate-500">
          Rendering 3D...
        </div>
      )}
    </div>
  );
}

export function ShipGalleryContent({
  filter,
  onFilterChange,
  selectedId,
  onSelectUnit,
  onOpenFactionDossier,
}: ShipGalleryContentProps) {
  const [zoom, setZoom] = useState<number>(1.0);
  const [shipSearch, setShipSearch] = useState<string>('');

  const featuredUnits = useMemo(
    () =>
      ['mars', 'imperator', 'resolute', 'sovereign', 'alpha', 'wasp']
        .map((id) => UNITS[id])
        .filter((u): u is UnitDef => Boolean(u) && (filter === 'all' || u.faction === filter)),
    [filter],
  );

  const normalizedSearch = shipSearch.trim().toLowerCase();

  const allUnits = useMemo(
    () =>
      PLAYABLE_UNIT_IDS.map((id) => UNITS[id]).filter((u) => {
        if (!u) return false;
        if (filter !== 'all' && u.faction !== filter) return false;
        if (!normalizedSearch) return true;
        return (
          u.name.toLowerCase().includes(normalizedSearch) ||
          u.shipClass.toLowerCase().includes(normalizedSearch) ||
          u.role.toLowerCase().includes(normalizedSearch)
        );
      }),
    [filter, normalizedSearch],
  );

  const factionCounts = useMemo(
    () => ({
      thanaric: PLAYABLE_UNIT_IDS.filter((id) => UNITS[id]?.faction === 'thanaric').length,
      xyntaria: PLAYABLE_UNIT_IDS.filter((id) => UNITS[id]?.faction === 'xyntaria').length,
      vanati: PLAYABLE_UNIT_IDS.filter((id) => UNITS[id]?.faction === 'vanati').length,
      dronos: PLAYABLE_UNIT_IDS.filter((id) => UNITS[id]?.faction === 'dronos').length,
    }),
    [],
  );

  const selected = UNITS[selectedId] ?? UNITS['mars'];

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden" data-testid="ship-gallery-workspace">
      {/* Unified Gallery Filter & Search Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 sm:px-6 py-2.5 border-b border-slate-800/80 bg-[#080d16] shrink-0">
        <div className="flex items-center gap-1 bg-slate-900/90 p-1 border border-slate-800 overflow-x-auto hud-scroll max-w-full">
          {(['all', 'thanaric', 'xyntaria', 'vanati', 'dronos'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              data-testid={`gallery-filter-${tab}`}
              onClick={() => {
                audio.playUiClick();
                onFilterChange(tab);
              }}
              className={`px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                filter === tab
                  ? tab === 'xyntaria'
                    ? 'bg-emerald-700 text-emerald-50 font-semibold'
                    : tab === 'thanaric'
                      ? 'bg-red-800 text-amber-100 font-semibold'
                      : tab === 'dronos'
                        ? 'bg-orange-700 text-orange-50 font-semibold'
                        : 'bg-slate-200 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {tab === 'all'
                ? `All (${PLAYABLE_UNIT_IDS.length})`
                : tab === 'thanaric'
                  ? `Thanaric (${factionCounts.thanaric})`
                  : tab === 'xyntaria'
                    ? `Xyntaria (${factionCounts.xyntaria})`
                    : tab === 'dronos'
                      ? `Dronos (${factionCounts.dronos})`
                      : `Vanati (${factionCounts.vanati})`}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={shipSearch}
            onChange={(e) => setShipSearch(e.target.value)}
            placeholder="Filter hulls by name, class, role..."
            aria-label="Filter ships"
            className="w-full bg-[#0d1421] border border-slate-800 focus:border-slate-500 focus:outline-none text-xs text-slate-100 placeholder-slate-500 pl-8 pr-7 py-1.5"
          />
          {shipSearch && (
            <button
              type="button"
              aria-label="Clear ship filter"
              onClick={() => setShipSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Split */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Scrollable Left Grid */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto hud-scroll p-3 sm:p-6 space-y-6 sm:space-y-8">
          {/* Spotlight Showcase */}
          {!normalizedSearch && featuredUnits.length > 0 && (
            <section>
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <h2 className="text-xs font-mono-hud text-slate-400 tracking-wider">
                  Featured 3D Hulls
                </h2>
                <span className="hidden sm:inline text-xs text-slate-500">
                  Procedural armor plating · Rotating turrets · Inspect any ship in 3D
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {featuredUnits.map((u) => {
                  const active = selectedId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        audio.playUiClick();
                        onSelectUnit(u.id);
                      }}
                      className={`text-left border transition-colors cursor-pointer bg-[#0b111d] ${
                        active
                          ? u.faction === 'thanaric'
                            ? 'border-[#e4b44f]'
                            : u.faction === 'xyntaria'
                              ? 'border-[#34d399]'
                              : u.faction === 'dronos'
                                ? 'border-[#ea6c24]'
                                : 'border-[#38bdf8]'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <ShipThumb3D unit={u} priority={true} height={155} />
                      <div className="px-3.5 py-2.5 border-t border-slate-800/80">
                        <div className="text-sm font-semibold text-slate-100">{u.name}</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {u.faction === 'thanaric' ? 'Thanaric' : u.faction === 'xyntaria' ? 'Xyntaria' : u.faction === 'dronos' ? 'Dronos' : 'Vanati'} · {u.role}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Complete Roster */}
          <section>
            <div className="flex items-baseline justify-between gap-2 mb-3">
              <h2 className="text-xs font-mono-hud text-slate-400 tracking-wider">
                Full Fleet Registry
              </h2>
              <span className="text-xs font-mono-hud tabular-nums text-slate-500">
                {allUnits.length} {allUnits.length === 1 ? 'vessel' : 'vessels'}
              </span>
            </div>
            {allUnits.length === 0 ? (
              <div className="border border-slate-800/90 bg-[#0a101b] p-6 text-xs text-slate-400">
                No warships match “{shipSearch}” under the selected faction filter.
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                {allUnits.map((u) => {
                  const active = selectedId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        audio.playUiClick();
                        onSelectUnit(u.id);
                      }}
                      className={`text-left border transition-colors cursor-pointer bg-[#0a101b] ${
                        active
                          ? u.faction === 'thanaric'
                            ? 'border-[#e4b44f]'
                            : u.faction === 'xyntaria'
                              ? 'border-[#34d399]'
                              : u.faction === 'dronos'
                                ? 'border-[#ea6c24]'
                                : 'border-[#38bdf8]'
                          : 'border-slate-800/90 hover:border-slate-600'
                      }`}
                    >
                      <ShipThumb3D unit={u} height={96} />
                      <div className="px-2.5 py-2 border-t border-slate-800/60">
                        <div className="text-xs font-semibold text-slate-100 truncate">{u.name}</div>
                        <div className="text-[11px] text-slate-500 truncate tabular-nums">
                          {u.shipClass} · {u.cost > 0 ? `${u.cost} cr` : 'Base'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Detail Inspector with live interactive 3D ShipModelViewer */}
        <aside className="w-full lg:w-[420px] max-h-[46dvh] lg:max-h-none shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#090e17] flex flex-col overflow-y-auto hud-scroll">
          <div className="relative h-[210px] sm:h-[270px] lg:h-[340px] shrink-0 border-b border-slate-800 bg-[#060b14]">
            <ShipModelViewer unitId={selected.id} zoomFactor={zoom} />
            <div className="absolute top-2.5 left-3 text-[10px] uppercase tracking-wider text-slate-400 pointer-events-none">
              <span className="hidden lg:inline">Drag to rotate · Scroll to zoom</span>
              <span className="lg:hidden">Drag to rotate · Pinch to zoom</span>
            </div>
            <div className="absolute bottom-2 right-2 flex gap-1">
              <button
                type="button"
                aria-label="Zoom out preview"
                onClick={() => setZoom((z) => Math.max(0.65, +(z - 0.2).toFixed(2)))}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Zoom in preview"
                onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}
                className="hud-btn p-1.5 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-5 space-y-5">
            <div>
              <div className="text-[11px] font-mono-hud text-slate-400">
                {selected.faction === 'thanaric'
                  ? 'Thanaric Imperial Navy'
                  : selected.faction === 'xyntaria'
                    ? 'United Federation of Xyntaria'
                    : selected.faction === 'dronos'
                      ? 'Dronos Crusaders'
                      : 'Vanati Republic'}{' '}
                · <span className="capitalize">{selected.shipClass}</span>
              </div>
              <h3 className="text-xl font-bold text-slate-50 mt-0.5">{selected.name}</h3>
              <div className="text-xs text-slate-300 mt-0.5">{selected.role}</div>
              <p className="text-xs text-slate-400 leading-relaxed mt-2.5">{selected.description}</p>
            </div>

            {onOpenFactionDossier && (
              <button
                type="button"
                data-testid="gallery-open-faction-dossier-btn"
                onClick={() => {
                  audio.playUiClick();
                  onOpenFactionDossier(selected.faction);
                }}
                className="w-full hud-btn py-2 px-3 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>
                    Read{' '}
                    {selected.faction === 'thanaric'
                      ? 'Thanaric Navy'
                      : selected.faction === 'xyntaria'
                        ? 'Xyntaria Federation'
                        : selected.faction === 'dronos'
                          ? 'Dronos Crusaders'
                          : 'Vanati Republic'}{' '}
                    Dossier
                  </span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Core stats */}
            <div className="grid grid-cols-3 gap-2 font-mono-hud tabular-nums text-xs border-y border-slate-800 py-3">
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Shield</div>
                <div className="text-sky-300 font-semibold">{selected.maxShield}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Armor</div>
                <div className="text-amber-300 font-semibold">{selected.maxArmor}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Hull</div>
                <div className="text-emerald-300 font-semibold">{selected.maxHull}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Speed</div>
                <div className="text-slate-200">{selected.speed}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Sensors</div>
                <div className="text-slate-200">{selected.sensorRange}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500 uppercase">Cost / Cap</div>
                <div className="text-slate-200">
                  {selected.cost} / {selected.fleetSupply}
                </div>
              </div>
            </div>

            {/* Special abilities */}
            {selected.abilities.length > 0 && (
              <div>
                <div className="text-[11px] font-mono-hud text-amber-300/90 mb-2">
                  Special Abilities
                </div>
                <div className="space-y-2">
                  {selected.abilities.map((ab) => (
                    <div key={ab.id} className="bg-slate-900/70 border border-slate-800 p-2.5">
                      <div className="text-xs font-semibold text-slate-100">{ab.name}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">{ab.description}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Hangars */}
            {selected.hangars.length > 0 && (
              <div>
                <div className="text-[11px] font-mono-hud text-slate-400 mb-1.5">
                  Hangar Complement
                </div>
                <div className="space-y-1 text-xs text-slate-300">
                  {selected.hangars.map((h, i) => (
                    <div key={i} className="flex justify-between font-mono-hud tabular-nums">
                      <span>{UNITS[h.unitId]?.name}</span>
                      <span className="text-slate-400">
                        {h.squadronCount}×{h.squadronSize}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Weapons */}
            {selected.hardpoints.length > 0 && (
              <div>
                <div className="text-[11px] font-mono-hud text-slate-400 mb-1.5">
                  Armament
                </div>
                <div className="space-y-1.5 text-xs">
                  {Array.from(new Set(selected.hardpoints.map((h) => h.weaponId))).map((wid) => {
                    const count = selected.hardpoints.filter((h) => h.weaponId === wid).length;
                    const w = WEAPONS[wid];
                    const tag = getWeaponTag(w);
                    return (
                      <div key={wid} className="bg-slate-900/55 border border-slate-800/80 px-2 py-1.5">
                        <div className="flex justify-between items-center gap-2 text-slate-200">
                          <span className="truncate font-medium">
                            {count}× {w.name}
                          </span>
                          <div className="flex items-center gap-1 shrink-0 text-[10px] font-mono-hud">
                            {w.chargeTime && w.chargeTime > 0 && (
                              <span className="text-amber-200">CHG {w.chargeTime.toFixed(1)}s ·</span>
                            )}
                            <span className="text-slate-300">{tag.label}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 mt-1 text-[10px] font-mono-hud tabular-nums text-slate-400">
                          <span>
                            DMG {w.damage}
                            {w.burstCount > 1 ? `×${w.burstCount}` : ''}
                          </span>
                          <span>RNG {w.range}</span>
                          {w.shieldMult >= 1.5 && <span className="text-violet-300">SHD ×{w.shieldMult}</span>}
                          {w.armorMult >= 1.2 && <span className="text-amber-300">ARM ×{w.armorMult}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

export function ShipGallery({ onBack, initialFilter, initialUnitId }: ShipGalleryProps) {
  const [filter, setFilter] = useState<'all' | FactionId>(initialFilter ?? 'all');
  const [selectedId, setSelectedId] = useState<string>(
    initialUnitId && UNITS[initialUnitId] ? initialUnitId : 'mars',
  );

  return (
    <div className="fixed inset-0 z-30 bg-[#06090f] text-slate-100 flex flex-col overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-3 sm:px-6 py-3 sm:py-4 border-b border-slate-800/80 bg-[#090e17] shrink-0">
        <div className="flex items-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              onBack();
            }}
            className="hud-btn px-3 py-1.5 text-xs uppercase tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h1 className="text-base sm:text-lg font-semibold tracking-wider uppercase whitespace-nowrap">
            Naval Hull Gallery
          </h1>
        </div>
      </div>

      <ShipGalleryContent
        filter={filter}
        onFilterChange={setFilter}
        selectedId={selectedId}
        onSelectUnit={setSelectedId}
      />
    </div>
  );
}
