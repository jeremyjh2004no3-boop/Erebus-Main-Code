import { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, Medal, Search, Shield, Users } from 'lucide-react';
import type { FactionId } from '../data/types';
import { ALL_FACTION_IDS, FACTIONS } from '../data/factions';
import type { PortraitRole } from '../data/portraits';
import {
  ADMIRAL_HIERARCHY,
  ADMIRAL_HIERARCHY_ORDER,
  getVisibleAdmiralsForDirectory,
  getVisibleFactionsForDirectory,
  type AdmiralProfile,
} from '../engine/admirals';
import { getAdmiralCodexEntry } from '../data/admiralCodex';
import { audio } from '../engine/audio';

interface AdmiralsMenuProps {
  devModeEnabled?: boolean;
  onBack: () => void;
}

const FACTION_BADGE_CLASS: Record<FactionId, string> = {
  thanaric: 'border-amber-500/60 bg-amber-950/50 text-amber-200',
  xyntaria: 'border-emerald-500/60 bg-emerald-950/50 text-emerald-200',
  vanati: 'border-sky-500/60 bg-sky-950/50 text-sky-200',
  dronos: 'border-orange-500/60 bg-orange-950/50 text-orange-200',
  kurax: 'border-purple-500/60 bg-purple-950/50 text-purple-200',
};

export function AdmiralsMenu({ devModeEnabled = false, onBack }: AdmiralsMenuProps) {
  const visibleFactions = useMemo(
    () => getVisibleFactionsForDirectory(devModeEnabled),
    [devModeEnabled],
  );
  const visibleAdmirals = useMemo(
    () => getVisibleAdmiralsForDirectory(devModeEnabled),
    [devModeEnabled],
  );

  const [rankFilter, setRankFilter] = useState<'all' | PortraitRole>('all');
  const [factionFilter, setFactionFilter] = useState<'all' | FactionId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(() => visibleAdmirals[0]?.id ?? '');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const effectiveFactionFilter: 'all' | FactionId =
    !devModeEnabled && factionFilter === 'kurax' ? 'all' : factionFilter;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleAdmirals
      .filter((adm) => {
        if (rankFilter !== 'all' && adm.role !== rankFilter) return false;
        if (effectiveFactionFilter !== 'all' && adm.faction !== effectiveFactionFilter) return false;
        if (q) {
          const hay = `${adm.name} ${adm.title} ${adm.rankLabel} ${FACTIONS[adm.faction].name}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          b.rankTier - a.rankTier ||
          ALL_FACTION_IDS.indexOf(a.faction) - ALL_FACTION_IDS.indexOf(b.faction) ||
          a.name.localeCompare(b.name),
      );
  }, [visibleAdmirals, rankFilter, effectiveFactionFilter, searchQuery]);

  const selectedAdmiral: AdmiralProfile | null = useMemo(() => {
    return filtered.find((a) => a.id === selectedId) ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  const selectedCodex = selectedAdmiral ? getAdmiralCodexEntry(selectedAdmiral.id) : null;

  const renderDetailPanel = (adm: AdmiralProfile) => {
    const rankSpec = ADMIRAL_HIERARCHY[adm.role];
    const factionDef = FACTIONS[adm.faction];
    const codex = selectedCodex ?? getAdmiralCodexEntry(adm.id);

    return (
      <div
        data-testid="admiral-detail-panel"
        className="flex-1 min-h-0 overflow-y-auto hud-scroll p-4 sm:p-6 space-y-5 bg-[#060a14]/90"
      >
        {/* Top Officer Dossier Banner */}
        <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start pb-5 border-b border-slate-800/90">
          <div
            className="w-28 h-36 sm:w-32 sm:h-40 shrink-0 border-2 bg-slate-950 overflow-hidden shadow-xl mx-auto sm:mx-0"
            style={{ borderColor: adm.accentColor }}
          >
            <img
              src={adm.src}
              alt={adm.name}
              draggable={false}
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="flex-1 min-w-0 w-full space-y-2.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span
                className="px-2 py-0.5 text-[10px] font-mono-hud font-bold uppercase tracking-wider border"
                style={{
                  borderColor: rankSpec.accentColor,
                  color: rankSpec.accentColor,
                  backgroundColor: `${rankSpec.accentColor}18`,
                }}
              >
                Rank {rankSpec.tier} · {rankSpec.label}
              </span>
              <span
                className={`px-2 py-0.5 text-[10px] font-mono-hud uppercase tracking-wider border ${FACTION_BADGE_CLASS[adm.faction]}`}
              >
                {factionDef.name}
              </span>
            </div>

            <div>
              <h2
                data-testid="admiral-detail-name"
                className="text-xl sm:text-2xl font-bold tracking-[0.04em] text-slate-50 leading-tight"
              >
                {adm.name}
              </h2>
              <div className="text-xs sm:text-sm text-slate-300 mt-0.5">
                {adm.title} · <span className="text-slate-400">{adm.archetype}</span>
              </div>
            </div>

            {/* Key Naval Metrics */}
            <div className="grid grid-cols-3 gap-2 pt-1 max-w-md mx-auto sm:mx-0">
              <div className="px-2.5 py-1.5 border border-slate-800 bg-[#0a111f] text-center sm:text-left">
                <div className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
                  Cmd Cap
                </div>
                <div className="text-sm font-mono-hud font-bold text-sky-300">
                  {adm.maxCommandPoints}
                </div>
              </div>
              <div className="px-2.5 py-1.5 border border-slate-800 bg-[#0a111f] text-center sm:text-left">
                <div className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
                  Morale Aura
                </div>
                <div className="text-sm font-mono-hud font-bold text-emerald-300">
                  +{adm.moraleBonus}
                </div>
              </div>
              <div className="px-2.5 py-1.5 border border-slate-800 bg-[#0a111f] text-center sm:text-left">
                <div className="text-[9px] font-mono-hud uppercase tracking-wider text-slate-500">
                  Commission
                </div>
                <div className="text-sm font-mono-hud font-bold text-amber-300">
                  {adm.hireCost} cr
                </div>
              </div>
            </div>

            {/* Perk Chips */}
            {adm.perkLabels.length > 0 && (
              <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                {adm.perkLabels.map((lbl) => (
                  <span
                    key={lbl}
                    className="px-2 py-0.5 text-[10px] font-mono-hud border border-slate-700 bg-slate-900/90 text-slate-200"
                  >
                    {lbl}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Codex Entry / History / Biography Sections (kept empty for now as requested) */}
        <div className="space-y-3.5">
          <section
            data-testid="admiral-section-codex"
            className="border border-slate-800 bg-[#090f1b]/95 p-4"
          >
            <div className="flex items-center gap-2 text-[11px] font-mono-hud uppercase tracking-[0.18em] text-amber-300 mb-2">
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Codex Entry</span>
            </div>
            <div
              data-testid="admiral-codex-text"
              className="min-h-[64px] text-xs text-slate-200 leading-relaxed whitespace-pre-wrap"
            >
              {codex.codexEntry}
            </div>
          </section>

          <section
            data-testid="admiral-section-history"
            className="border border-slate-800 bg-[#090f1b]/95 p-4"
          >
            <div className="flex items-center gap-2 text-[11px] font-mono-hud uppercase tracking-[0.18em] text-sky-300 mb-2">
              <Shield className="w-3.5 h-3.5 shrink-0" />
              <span>History</span>
            </div>
            <div
              data-testid="admiral-history-text"
              className="min-h-[64px] text-xs text-slate-200 leading-relaxed whitespace-pre-wrap"
            >
              {codex.history}
            </div>
          </section>

          <section
            data-testid="admiral-section-biography"
            className="border border-slate-800 bg-[#090f1b]/95 p-4"
          >
            <div className="flex items-center gap-2 text-[11px] font-mono-hud uppercase tracking-[0.18em] text-emerald-300 mb-2">
              <Medal className="w-3.5 h-3.5 shrink-0" />
              <span>Biography</span>
            </div>
            <div
              data-testid="admiral-biography-text"
              className="min-h-[64px] text-xs text-slate-200 leading-relaxed whitespace-pre-wrap"
            >
              {codex.biography}
            </div>
          </section>
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="admirals-menu-screen"
      className="fixed inset-0 z-30 flex flex-col bg-[#04070e] text-slate-100 overflow-hidden"
    >
      {/* Top Header */}
      <header className="shrink-0 border-b border-slate-800 bg-[#070c17]/95 px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            data-testid="admirals-back-btn"
            onClick={() => {
              audio.playUiClick();
              onBack();
            }}
            className="hud-btn min-h-[38px] px-3 py-1.5 text-xs font-medium uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          {mobileDetailOpen && (
            <button
              type="button"
              data-testid="admirals-roster-btn"
              onClick={() => {
                audio.playUiClick();
                setMobileDetailOpen(false);
              }}
              className="md:hidden hud-btn min-h-[38px] px-2.5 py-1.5 text-xs font-medium uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer border-amber-500/50 text-amber-200"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Roster</span>
            </button>
          )}
          <div className="min-w-0">
            <div className="text-[10px] font-mono-hud uppercase tracking-[0.2em] text-amber-300/90 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Naval Command Archive</span>
            </div>
            <h1 className="text-sm sm:text-lg font-bold tracking-[0.06em] text-slate-50 truncate">
              Admirals Directory ({filtered.length}/{visibleAdmirals.length})
            </h1>
          </div>
        </div>
      </header>

      {/* Filter Bar (hidden when mobile detail view is open) */}
      <div
        className={`${mobileDetailOpen ? 'hidden md:flex' : 'flex'} shrink-0 flex-col gap-2 px-3 sm:px-6 py-2.5 border-b border-slate-800/80 bg-[#070d18]/90`}
      >
        {/* Rank Filters (All 5 Ranks) */}
        <div className="flex items-center gap-1.5 overflow-x-auto hud-scroll pb-0.5">
          <button
            type="button"
            data-testid="admiral-rank-filter-all"
            onClick={() => {
              audio.playUiClick();
              setRankFilter('all');
            }}
            className={`min-h-[32px] px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border shrink-0 cursor-pointer ${
              rankFilter === 'all'
                ? 'bg-slate-100 text-slate-950 border-white font-bold'
                : 'bg-[#0b1220] text-slate-300 border-slate-700 hover:border-slate-500'
            }`}
          >
            All Ranks
          </button>
          {ADMIRAL_HIERARCHY_ORDER.map((role) => {
            const spec = ADMIRAL_HIERARCHY[role];
            const active = rankFilter === role;
            return (
              <button
                key={role}
                type="button"
                data-testid={`admiral-rank-filter-${role}`}
                onClick={() => {
                  audio.playUiClick();
                  setRankFilter(role);
                }}
                className={`min-h-[32px] px-2.5 py-1 text-[10px] font-mono-hud uppercase tracking-wider border shrink-0 cursor-pointer ${
                  active
                    ? 'font-bold text-slate-950'
                    : 'bg-[#0b1220] text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
                style={
                  active
                    ? { backgroundColor: spec.accentColor, borderColor: spec.accentColor }
                    : undefined
                }
              >
                T{spec.tier} · {spec.label}
              </button>
            );
          })}
        </div>

        {/* Faction Filter + Search */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 overflow-x-auto hud-scroll flex-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                audio.playUiClick();
                setFactionFilter('all');
              }}
              className={`min-h-[30px] px-2 py-0.5 text-[10px] font-mono-hud uppercase tracking-wider border shrink-0 cursor-pointer ${
                effectiveFactionFilter === 'all'
                  ? 'bg-amber-500/20 border-amber-400 text-amber-100 font-semibold'
                  : 'bg-[#0a101d] border-slate-700/80 text-slate-400 hover:text-slate-200'
              }`}
            >
              All Factions
            </button>
            {visibleFactions.map((fid) => (
              <button
                key={fid}
                type="button"
                data-testid={`admiral-faction-filter-${fid}`}
                onClick={() => {
                  audio.playUiClick();
                  setFactionFilter(fid);
                }}
                className={`min-h-[30px] px-2 py-0.5 text-[10px] font-mono-hud uppercase tracking-wider border shrink-0 cursor-pointer ${
                  effectiveFactionFilter === fid
                    ? FACTION_BADGE_CLASS[fid]
                    : 'bg-[#0a101d] border-slate-700/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                {FACTIONS[fid].shortName}
              </button>
            ))}
          </div>

          <label className="relative flex items-center w-full sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search officer or title..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#0a101d] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>
      </div>

      {/* Main Split Content (Master Roster List + Detail Inspector) */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Roster List (Full width on mobile unless mobileDetailOpen, left sidebar on md+) */}
        <div
          className={`${
            mobileDetailOpen ? 'hidden md:flex' : 'flex'
          } flex-col w-full md:w-[370px] lg:w-[410px] shrink-0 border-r border-slate-800 bg-[#050912] overflow-y-auto hud-scroll divide-y divide-slate-800/70`}
        >
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No admirals match your current rank, faction, or search filters.
            </div>
          ) : (
            filtered.map((adm) => {
              const isSelected = selectedAdmiral?.id === adm.id;
              return (
                <button
                  key={adm.id}
                  type="button"
                  data-testid={`admiral-list-item-${adm.id}`}
                  onClick={() => {
                    audio.playUiClick(580);
                    setSelectedId(adm.id);
                    setMobileDetailOpen(true);
                  }}
                  className={`w-full px-3 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-slate-800/70 border-l-2'
                      : 'hover:bg-slate-900/70 border-l-2 border-l-transparent'
                  }`}
                  style={isSelected ? { borderLeftColor: adm.accentColor } : undefined}
                >
                  <div
                    className="w-11 h-14 shrink-0 border bg-slate-950 overflow-hidden"
                    style={{ borderColor: adm.accentColor }}
                  >
                    <img
                      src={adm.src}
                      alt={adm.name}
                      draggable={false}
                      className="w-full h-full object-cover object-top"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100 truncate">
                        {adm.name}
                      </span>
                      <span
                        className="text-[9.5px] font-mono-hud uppercase shrink-0"
                        style={{ color: adm.accentColor }}
                      >
                        R{adm.rankTier}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {adm.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span
                        className={`px-1.5 py-px text-[9px] font-mono-hud uppercase border ${FACTION_BADGE_CLASS[adm.faction]}`}
                      >
                        {FACTIONS[adm.faction].shortName}
                      </span>
                      <span className="text-[9.5px] font-mono-hud text-slate-400">
                        {adm.rankLabel}
                      </span>
                      <span className="text-[9.5px] font-mono-hud text-sky-300/80 ml-auto">
                        Cap {adm.maxCommandPoints}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Detail View (Always shown on md+, shown on mobile when mobileDetailOpen is true) */}
        <div
          className={`${
            mobileDetailOpen ? 'flex' : 'hidden md:flex'
          } flex-1 min-w-0 flex-col bg-[#060a14]`}
        >
          {selectedAdmiral ? (
            renderDetailPanel(selectedAdmiral)
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
              Select an admiral from the roster to inspect their dossier.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
