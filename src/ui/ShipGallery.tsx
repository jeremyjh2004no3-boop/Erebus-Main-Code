import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Compass,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { FactionId, UnitDef } from '../data/types';
import { PLAYABLE_UNIT_IDS, UNITS } from '../data/units';
import { WEAPONS, getWeaponTag } from '../data/weapons';
import { resolveUnitTacticalDecal, TACTICAL_DECALS } from '../data/shipClassDecals';
import { ShipModelViewer } from '../render3d/ShipModelViewer';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';
import { audio } from '../engine/audio';
import { ShipClassDecal } from './ShipClassDecal';
import {
  buildGalleryClassSections,
  GALLERY_CLASS_TIERS,
  GALLERY_FACTION_META,
  GALLERY_FACTION_ORDER,
  getGalleryClassCounts,
  type GalleryClassTier,
  type GalleryFactionFilter,
} from './shipGalleryOrder';

export interface ShipGalleryProps {
  onBack: () => void;
  onOpenCodex?: (faction?: FactionId) => void;
  initialFilter?: GalleryFactionFilter;
  initialClassFilter?: GalleryClassTier;
  initialUnitId?: string;
  devModeEnabled?: boolean;
}

function ShipThumb3D({
  unit,
  accentHex,
  priority = false,
  height = 116,
}: {
  unit: UnitDef;
  accentHex: string;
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
      style={{
        height: `${height}px`,
        backgroundImage: `radial-gradient(ellipse at 50% 62%, ${accentHex}1b 0%, rgba(7,13,24,0.98) 72%)`,
      }}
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
          className="w-full h-full object-contain block transition-transform duration-200 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="text-[10px] font-mono-hud tracking-wider uppercase text-slate-500">
          Rendering Hull...
        </div>
      )}
    </div>
  );
}

export function ShipGallery({
  onBack,
  onOpenCodex,
  initialFilter = 'all',
  initialClassFilter = 'all',
  initialUnitId,
  devModeEnabled = false,
}: ShipGalleryProps) {
  const safeInitialFilter: GalleryFactionFilter =
    !devModeEnabled && initialFilter === 'kurax' ? 'all' : initialFilter;
  const [filter, setFilter] = useState<GalleryFactionFilter>(safeInitialFilter);
  const [classFilter, setClassFilter] = useState<GalleryClassTier>(initialClassFilter);
  const [shipSearch, setShipSearch] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1.0);

  const visibleFactions = useMemo<FactionId[]>(
    () => (devModeEnabled ? [...GALLERY_FACTION_ORDER, 'kurax'] : GALLERY_FACTION_ORDER),
    [devModeEnabled],
  );

  const playableUnits = useMemo(
    () =>
      PLAYABLE_UNIT_IDS.map((id) => UNITS[id])
        .filter((u): u is UnitDef => Boolean(u) && (devModeEnabled || u.faction !== 'kurax')),
    [devModeEnabled],
  );

  const sections = useMemo(
    () => buildGalleryClassSections(playableUnits, filter, classFilter, shipSearch),
    [playableUnits, filter, classFilter, shipSearch],
  );

  const visibleUnits = useMemo(
    () => sections.flatMap((s) => s.units),
    [sections],
  );

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialUnitId && UNITS[initialUnitId]) return initialUnitId;
    const defaultSections = buildGalleryClassSections(playableUnits, initialFilter, initialClassFilter, '');
    return defaultSections[0]?.units[0]?.id ?? 'thanaric_command_ship';
  });

  // Keep selection aligned when switching to an explicit initialUnitId prop
  useEffect(() => {
    if (initialUnitId && UNITS[initialUnitId]) {
      setSelectedId(initialUnitId);
    }
  }, [initialUnitId]);

  const classCounts = useMemo(
    () => getGalleryClassCounts(playableUnits, filter, shipSearch),
    [playableUnits, filter, shipSearch],
  );

  const factionCounts = useMemo(() => {
    const out: Record<FactionId, number> = {
      thanaric: 0,
      xyntaria: 0,
      vanati: 0,
      dronos: 0,
      kurax: 0,
    };
    for (const u of playableUnits) {
      out[u.faction]++;
    }
    return out;
  }, [playableUnits]);

  // Escape closes search first, then returns to previous screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (shipSearch) {
          setShipSearch('');
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, shipSearch]);

  const selected = UNITS[selectedId] ?? visibleUnits[0] ?? playableUnits[0];
  const selectedMeta = GALLERY_FACTION_META[selected.faction];
  const selectedDecalId = resolveUnitTacticalDecal(selected);
  const selectedDecalSpec = TACTICAL_DECALS[selectedDecalId];
  const maxStatBar = Math.max(1, selected.maxShield, selected.maxArmor, selected.maxHull);

  return (
    <div
      className="fixed inset-0 z-30 bg-[#06090f] text-slate-100 flex flex-col overflow-hidden"
      data-testid="ship-gallery-screen"
    >
      {/* Standalone Naval Shipyard Header */}
      <header className="flex items-center justify-between gap-3 sm:gap-6 px-3 sm:px-6 py-3 sm:py-3.5 border-b border-slate-800/90 bg-[#090e17] shrink-0">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            data-testid="gallery-back-btn"
            onClick={() => {
              audio.playUiClick();
              onBack();
            }}
            className="hud-btn px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-sky-300 shrink-0 hidden sm:block" />
              <h1 className="text-base sm:text-lg font-bold tracking-wide text-slate-50 truncate">
                Naval Hull Gallery
              </h1>
            </div>
            <p className="hidden sm:block text-[11px] font-mono-hud text-slate-400">
              Erebus Shipyard Registry · Ordered by Class Tier &amp; Faction · {playableUnits.length} Combat Vessels
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenCodex && (
            <button
              type="button"
              data-testid="gallery-open-codex-btn"
              onClick={() => {
                audio.playUiClick();
                onOpenCodex(filter === 'all' ? undefined : filter);
              }}
              className="hud-btn px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              <span>Galactic Codex</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          )}
        </div>
      </header>

      {/* Two-Tier Faction + Class Filter Toolbar */}
      <div
        className="border-b border-slate-800/80 bg-[#080d16] px-3 sm:px-6 py-2.5 space-y-2 shrink-0"
        data-testid="ship-gallery-workspace"
      >
        {/* Row 1: Factions + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 border border-slate-800 overflow-x-auto hud-scroll max-w-full">
            <button
              type="button"
              data-testid="gallery-filter-all"
              onClick={() => {
                audio.playUiClick();
                setFilter('all');
              }}
              className={`px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                filter === 'all'
                  ? 'bg-slate-200 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              All Factions ({playableUnits.length})
            </button>
            {visibleFactions.map((fid) => {
              const meta = GALLERY_FACTION_META[fid];
              const isActive = filter === fid;
              return (
                <button
                  key={fid}
                  type="button"
                  data-testid={`gallery-filter-${fid}`}
                  onClick={() => {
                    audio.playUiClick();
                    setFilter(fid);
                    const nextUnits = buildGalleryClassSections(playableUnits, fid, classFilter, shipSearch).flatMap(
                      (s) => s.units,
                    );
                    if (nextUnits.length > 0 && UNITS[selectedId]?.faction !== fid) {
                      setSelectedId(nextUnits[0].id);
                    }
                  }}
                  className={`px-3 py-1 text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isActive ? meta.activeBtnClass : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {meta.shortName} ({factionCounts[fid]})
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="gallery-search-input"
              value={shipSearch}
              onChange={(e) => setShipSearch(e.target.value)}
              placeholder="Search name, class, role, decal..."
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

        {/* Row 2: Canonical Naval Class Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto hud-scroll pb-0.5">
          <button
            type="button"
            data-testid="gallery-class-all"
            onClick={() => {
              audio.playUiClick();
              setClassFilter('all');
            }}
            className={`px-2.5 py-1 text-[11px] font-mono-hud border transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              classFilter === 'all'
                ? 'border-sky-400/80 bg-sky-950/55 text-sky-100 font-semibold'
                : 'border-slate-800 bg-[#0a101b] text-slate-400 hover:text-slate-200 hover:border-slate-600'
            }`}
          >
            <span>All Classes</span>
            <span className="text-slate-400 tabular-nums">{classCounts.all}</span>
          </button>

          {GALLERY_CLASS_TIERS.map((tier) => {
            const count = classCounts[tier.id];
            const active = classFilter === tier.id;
            return (
              <button
                key={tier.id}
                type="button"
                data-testid={`gallery-class-${tier.id}`}
                disabled={count === 0}
                onClick={() => {
                  audio.playUiClick();
                  setClassFilter(tier.id);
                }}
                className={`px-2.5 py-1 text-[11px] font-mono-hud border transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'border-amber-300/80 bg-amber-950/45 text-amber-100 font-semibold'
                    : 'border-slate-800 bg-[#0a101b] text-slate-400 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                <ShipClassDecal
                  decalId={tier.decalId}
                  size={14}
                  color={active ? '#fde68a' : '#94a3b8'}
                />
                <span>{tier.shortLabel}</span>
                <span className="text-slate-500 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Class-by-Class Roster Canvas */}
        <div className="flex-1 min-w-0 min-h-0 overflow-y-auto hud-scroll p-3 sm:p-6 space-y-8">
          {sections.length === 0 ? (
            <div className="border border-slate-800/90 bg-[#0a101b] p-8 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-200">
                No vessels match current filters
              </div>
              <p className="text-xs text-slate-400">
                Try clearing the search box or switching class and faction filters.
              </p>
            </div>
          ) : (
            sections.map((section) => (
              <section key={section.meta.id} data-testid={`gallery-section-${section.meta.id}`}>
                {/* Class Section Header */}
                <div className="flex flex-wrap items-end justify-between gap-2 pb-2.5 mb-3.5 border-b border-slate-800/85">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 border border-slate-700/80 bg-[#0b1220] flex items-center justify-center shrink-0">
                      <ShipClassDecal
                        decalId={section.meta.decalId}
                        size={19}
                        color={filter === 'all' ? '#e2e8f0' : GALLERY_FACTION_META[filter].accentHex}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono-hud text-slate-500">
                          CLASS {section.meta.code}
                        </span>
                        <h2 className="text-sm font-bold tracking-wide text-slate-100 uppercase">
                          {section.meta.label}
                        </h2>
                      </div>
                      <p className="text-[11px] text-slate-400">{section.meta.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono-hud tabular-nums text-slate-400">
                    {section.units.length} {section.units.length === 1 ? 'hull' : 'hulls'}
                  </span>
                </div>

                {/* Hull Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {section.units.map((u) => {
                    const active = selected.id === u.id;
                    const fMeta = GALLERY_FACTION_META[u.faction];
                    return (
                      <button
                        key={u.id}
                        type="button"
                        data-testid={`gallery-ship-card-${u.id}`}
                        onClick={() => {
                          audio.playUiClick();
                          setSelectedId(u.id);
                        }}
                        className={`group relative text-left border transition-colors cursor-pointer bg-[#0a101b] overflow-hidden flex flex-col ${
                          active
                            ? `${fMeta.borderClass} bg-[#0e1626]`
                            : 'border-slate-800/90 hover:border-slate-600'
                        }`}
                      >
                        {/* Top faction accent hairline */}
                        <div
                          className="h-[2px] w-full shrink-0"
                          style={{
                            backgroundColor: active ? fMeta.accentHex : `${fMeta.accentHex}55`,
                          }}
                        />

                        {/* 3D Thumbnail Stage with Tactical Class Decal & Faction Code */}
                        <div className="relative">
                          <ShipThumb3D
                            unit={u}
                            accentHex={fMeta.accentHex}
                            priority={section.meta.id === 'command' || section.meta.id === 'capital'}
                            height={112}
                          />
                          <div className="absolute top-1.5 left-1.5 px-1 py-0.5 bg-[#060a12]/80 border border-slate-800/90">
                            <ShipClassDecal
                              unit={u}
                              size={16}
                              color={fMeta.accentHex}
                              showCode
                            />
                          </div>
                          {filter === 'all' && (
                            <span
                              className="absolute top-1.5 right-1.5 px-1.5 py-0.5 text-[9px] font-mono-hud font-bold tracking-wider bg-[#060a12]/85 border border-slate-800"
                              style={{ color: fMeta.accentHex }}
                            >
                              {fMeta.code}
                            </span>
                          )}
                        </div>

                        {/* Metadata Footer */}
                        <div className="px-2.5 py-2 border-t border-slate-800/70 flex-1 flex flex-col justify-between gap-1">
                          <div>
                            <div className="text-xs font-semibold text-slate-100 truncate">
                              {u.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {u.role}
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono-hud tabular-nums text-slate-500 pt-1 border-t border-slate-800/50">
                            <span className="capitalize">{u.shipClass}</span>
                            <span className="text-slate-300">
                              {u.isCommandShip
                                ? 'Admiral Rig'
                                : u.shipClass === 'base'
                                  ? 'Starbase'
                                  : `${u.cost} cr`}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Right Interactive 3D Blueprint & Spec Inspector */}
        <aside className="w-full lg:w-[440px] max-h-[48dvh] lg:max-h-none shrink-0 border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#090e17] flex flex-col overflow-y-auto hud-scroll">
          {/* Interactive 3D Stage */}
          <div
            className="relative h-[220px] sm:h-[270px] lg:h-[330px] shrink-0 border-b border-slate-800 bg-[#060b14]"
            style={{
              backgroundImage: `radial-gradient(circle at 50% 55%, ${selectedMeta.accentHex}16 0%, rgba(6,11,20,1) 75%)`,
            }}
          >
            <ShipModelViewer unitId={selected.id} zoomFactor={zoom} />
            <div className="absolute top-2.5 left-3 text-[10px] uppercase tracking-wider text-slate-400 pointer-events-none">
              <span className="hidden lg:inline">Drag to orbit · Scroll to zoom</span>
              <span className="lg:hidden">Drag to orbit · Pinch to zoom</span>
            </div>
            <div className="absolute top-2.5 right-3 px-2 py-1 bg-[#070c16]/85 border border-slate-800/90 pointer-events-none flex items-center gap-2">
              <ShipClassDecal
                unit={selected}
                size={22}
                color={selectedMeta.accentHex}
                showCode
              />
            </div>
            <div className="absolute bottom-2.5 right-2.5 flex gap-1">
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
            {/* Hull Title & Classification */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono-hud">
                <span className={selectedMeta.textClass}>{selectedMeta.name}</span>
                <span className="text-slate-400 uppercase">{selectedDecalSpec.label}</span>
              </div>
              <h3 className="text-xl font-bold text-slate-50 leading-tight">{selected.name}</h3>
              <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
                <span>{selected.role}</span>
                <span className="font-mono-hud text-[11px] text-slate-500 tabular-nums">
                  {selected.length}m × {selected.width}m
                </span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed pt-1.5">{selected.description}</p>
            </div>

            {onOpenCodex && (
              <button
                type="button"
                data-testid="gallery-open-faction-dossier-btn"
                onClick={() => {
                  audio.playUiClick();
                  onOpenCodex(selected.faction);
                }}
                className="w-full hud-btn py-2 px-3 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>Open {selectedMeta.shortName} Faction Dossier</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            )}

            {/* Hull Integrity Profile */}
            <div className="space-y-2.5 border-y border-slate-800 py-3.5">
              <div className="space-y-1.5">
                {[
                  {
                    label: 'Shields',
                    val: selected.maxShield,
                    text: 'text-sky-300',
                    bar: 'bg-sky-400',
                  },
                  {
                    label: 'Armor',
                    val: selected.maxArmor,
                    text: 'text-amber-300',
                    bar: 'bg-amber-400',
                  },
                  {
                    label: 'Hull',
                    val: selected.maxHull,
                    text: 'text-emerald-300',
                    bar: 'bg-emerald-400',
                  },
                ].map((row) => (
                  <div key={row.label} className="grid grid-cols-[60px_1fr_54px] items-center gap-2 text-xs font-mono-hud tabular-nums">
                    <span className="text-[10px] text-slate-500 uppercase">{row.label}</span>
                    <div className="h-1.5 bg-slate-900 border border-slate-800/80 overflow-hidden">
                      <div
                        className={`h-full ${row.bar}`}
                        style={{ width: `${Math.max(4, Math.round((row.val / maxStatBar) * 100))}%` }}
                      />
                    </div>
                    <span className={`${row.text} font-semibold text-right`}>{row.val}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 font-mono-hud tabular-nums text-xs border-t border-slate-800/60">
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Speed</div>
                  <div className="text-slate-200">{selected.speed}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Sensors</div>
                  <div className="text-slate-200">{selected.sensorRange}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Cost</div>
                  <div className="text-slate-200">{selected.cost > 0 ? selected.cost : '—'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500 uppercase">Supply</div>
                  <div className="text-slate-200">{selected.fleetSupply}</div>
                </div>
              </div>
            </div>

            {/* Special Abilities */}
            {selected.abilities.length > 0 && (
              <div>
                <div className="text-[11px] font-mono-hud text-amber-300/90 uppercase tracking-wider mb-2">
                  Special Directives &amp; Systems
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
                <div className="text-[11px] font-mono-hud text-slate-400 uppercase tracking-wider mb-1.5">
                  Hangar Complement
                </div>
                <div className="space-y-1.5 text-xs text-slate-300">
                  {selected.hangars.map((h, i) => (
                    <div
                      key={i}
                      className="flex justify-between items-center font-mono-hud tabular-nums bg-slate-900/45 border border-slate-800/70 px-2.5 py-1.5"
                    >
                      <span>{UNITS[h.unitId]?.name}</span>
                      <span className="text-slate-400">
                        {h.squadronCount} × {h.squadronSize} craft
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Weapons */}
            {selected.hardpoints.length > 0 && (
              <div>
                <div className="text-[11px] font-mono-hud text-slate-400 uppercase tracking-wider mb-1.5">
                  Hardpoint Armament
                </div>
                <div className="space-y-1.5 text-xs">
                  {Array.from(new Set(selected.hardpoints.map((h) => h.weaponId))).map((wid) => {
                    const count = selected.hardpoints.filter((h) => h.weaponId === wid).length;
                    const w = WEAPONS[wid];
                    const tag = getWeaponTag(w);
                    return (
                      <div key={wid} className="bg-slate-900/55 border border-slate-800/80 px-2.5 py-1.5">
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
