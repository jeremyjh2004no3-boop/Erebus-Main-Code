import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Search,
  X,
} from 'lucide-react';
import type { FactionId, UnitDef } from '../data/types';
import { UNITS } from '../data/units';
import { SECTOR_BY_ID } from '../data/galaxy';
import {
  CODEX_FACTIONS,
  CODEX_FACTION_ORDER,
  CODEX_OVERVIEW,
  CODEX_RANK_LADDER,
  getTechName,
  searchCodexEntries,
  type CodexChapterId,
  type CodexFactionDossier,
  type CodexTabId,
  type CodexTimelineEvent,
} from '../data/codex';
import { getCachedShipThumbnail, subscribeShipThumbnail } from '../render3d/shipThumbnailCache';
import { ShipGalleryContent } from './ShipGallery';
import { audio } from '../engine/audio';

import erebusHeroImg from '../assets/images/codex_erebus_core_1798482214388.jpg';
import thanaricHeroImg from '../assets/images/codex_thanaric_citadel_1798482213641.jpg';
import xyntariaHeroImg from '../assets/images/codex_xyntaria_bastion_1798482212270.jpg';
import vanatiHeroImg from '../assets/images/codex_vanati_shipyard_1798482212816.jpg';
import dronosHeroImg from '../assets/images/codex_dronos_foundry_1798638229391.jpg';

export type CodexViewTab = CodexTabId | 'ships';

const HERO_IMAGES: Record<CodexTabId, string> = {
  overview: erebusHeroImg,
  thanaric: thanaricHeroImg,
  xyntaria: xyntariaHeroImg,
  vanati: vanatiHeroImg,
  dronos: dronosHeroImg,
};

interface CodexScreenProps {
  initialTab?: CodexViewTab;
  initialGalleryFilter?: 'all' | FactionId;
  initialGalleryUnitId?: string;
  onBack: () => void;
}

const ACCENT_STYLES: Record<
  CodexTabId,
  {
    text: string;
    border: string;
    bar: string;
    subtleBg: string;
    scrimColor: string;
  }
> = {
  overview: {
    text: 'text-slate-200',
    border: 'border-slate-300',
    bar: 'bg-sky-400',
    subtleBg: 'bg-slate-900/55',
    scrimColor: 'rgba(15, 23, 42, 0.72)',
  },
  thanaric: {
    text: 'text-amber-300',
    border: 'border-amber-400',
    bar: 'bg-amber-400',
    subtleBg: 'bg-[#1a0d0e]/70',
    scrimColor: 'rgba(40, 11, 10, 0.78)',
  },
  xyntaria: {
    text: 'text-emerald-300',
    border: 'border-emerald-400',
    bar: 'bg-emerald-400',
    subtleBg: 'bg-[#091b14]/70',
    scrimColor: 'rgba(6, 32, 22, 0.78)',
  },
  vanati: {
    text: 'text-sky-300',
    border: 'border-sky-400',
    bar: 'bg-sky-400',
    subtleBg: 'bg-[#091624]/70',
    scrimColor: 'rgba(8, 28, 48, 0.78)',
  },
  dronos: {
    text: 'text-orange-300',
    border: 'border-orange-400',
    bar: 'bg-orange-400',
    subtleBg: 'bg-[#1c100a]/75',
    scrimColor: 'rgba(54, 20, 8, 0.78)',
  },
};

function CodexShipThumb({ unit, accentHex }: { unit: UnitDef; accentHex: string }) {
  const [src, setSrc] = useState<string | null>(() => getCachedShipThumbnail(unit.id));

  useEffect(() => {
    const cached = getCachedShipThumbnail(unit.id);
    if (cached) {
      setSrc(cached);
      return;
    }
    setSrc(null);
    return subscribeShipThumbnail(unit.id, (url) => setSrc(url), false);
  }, [unit.id]);

  return (
    <div
      className="relative w-full h-36 bg-[#070d18] overflow-hidden flex items-center justify-center border-b border-slate-800/80"
      style={{
        backgroundImage: `radial-gradient(ellipse at 50% 60%, ${accentHex}18 0%, rgba(7,13,24,0.95) 74%)`,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={`${unit.name} 3D hull render`}
          draggable={false}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain block"
        />
      ) : (
        <div className="text-[11px] font-mono-hud text-slate-400 px-3 text-center">
          {unit.name}
        </div>
      )}
    </div>
  );
}

function ArchivalHeroPlate({
  tab,
  catalogCode,
  title,
  kicker,
  caption,
}: {
  tab: CodexTabId;
  catalogCode: string;
  title: string;
  kicker: string;
  caption: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const style = ACCENT_STYLES[tab];

  useEffect(() => {
    setImgFailed(false);
  }, [tab]);

  return (
    <figure className="w-full">
      <div className="relative w-full aspect-[16/9] max-h-[390px] overflow-hidden border border-slate-800 bg-[#0b111d]">
        {!imgFailed ? (
          <img
            src={HERO_IMAGES[tab]}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center block"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              background: `linear-gradient(135deg, ${style.scrimColor} 0%, #06090f 100%)`,
            }}
          >
            <span className="text-sm font-mono-hud text-slate-300">{catalogCode}</span>
          </div>
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(6,9,15,0.18) 0%, rgba(6,9,15,0.34) 45%, rgba(6,9,15,0.92) 100%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 p-6 md:p-8 flex flex-col gap-1.5">
          <div className={`text-xs font-mono-hud tracking-[0.14em] ${style.text}`}>
            {catalogCode}
            <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
            <span className="text-slate-300">{kicker}</span>
          </div>
          <h2 className="text-3xl md:text-4xl lg:text-[42px] font-bold text-slate-50 leading-tight text-balance">
            {title}
          </h2>
        </div>
      </div>
      <figcaption className="mt-2.5 text-xs text-slate-400 italic">
        {caption}
      </figcaption>
    </figure>
  );
}

function InteractiveTimeline({
  events,
  tab,
}: {
  events: CodexTimelineEvent[];
  tab: CodexTabId;
}) {
  const [selectedId, setSelectedId] = useState<string>(events[0]?.id ?? '');
  const style = ACCENT_STYLES[tab];

  useEffect(() => {
    setSelectedId(events[0]?.id ?? '');
  }, [events]);

  const active = events.find((e) => e.id === selectedId) ?? events[0];
  if (!active) return null;

  return (
    <div className="border-t border-b border-slate-800/90 py-6 space-y-6">
      {/* Era selector rail */}
      <div className="flex items-stretch gap-2 overflow-x-auto pb-2 hud-scroll">
        {events.map((ev, idx) => {
          const isActive = ev.id === active.id;
          return (
            <button
              key={ev.id}
              type="button"
              data-testid={`codex-era-${ev.id}`}
              onClick={() => {
                audio.playUiClick(540 + idx * 20);
                setSelectedId(ev.id);
              }}
              className={`min-w-[148px] flex-1 text-left px-3.5 py-2.5 border cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 ${
                isActive
                  ? `${style.subtleBg} ${style.border} text-slate-50`
                  : 'bg-[#090e18] border-slate-800/90 text-slate-400 hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <div className={`text-[11px] font-mono-hud tabular-nums ${isActive ? style.text : 'text-slate-500'}`}>
                {ev.year}
              </div>
              <div className="mt-1 text-xs font-semibold leading-snug line-clamp-2">
                {ev.title}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected era narrative */}
      <div className="max-w-[70ch] space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-hud">
          <span className={style.text}>{active.year}</span>
          <span aria-hidden="true">·</span>
          <span>{active.era}</span>
          <span aria-hidden="true">·</span>
          <span>{active.location}</span>
        </div>
        <h4 className="text-xl font-semibold text-slate-50 text-balance">{active.title}</h4>
        <p className="text-[15px] text-slate-200 leading-relaxed">{active.summary}</p>
        <p className="text-[15px] text-slate-400 leading-[1.75]">{active.detail}</p>
      </div>
    </div>
  );
}

function DoctrineRadarBars({ dossier }: { dossier: CodexFactionDossier }) {
  const rows = [
    { label: 'Armor Endurance', value: dossier.doctrineProfile.armor },
    { label: 'Shield Capacity', value: dossier.doctrineProfile.shields },
    { label: 'Artillery & Firepower', value: dossier.doctrineProfile.firepower },
    { label: 'Fleet Mobility', value: dossier.doctrineProfile.mobility },
    { label: 'Shipyard Automation', value: dossier.doctrineProfile.automation },
    { label: 'Sensor & Optics Range', value: dossier.doctrineProfile.sensors },
  ];
  const style = ACCENT_STYLES[dossier.id];

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300">{row.label}</span>
            <span className="font-mono-hud tabular-nums text-slate-400">{row.value}</span>
          </div>
          <div className="h-1.5 w-full bg-slate-800/90 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${style.bar}`}
              style={{ width: `${row.value}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function FactionDossierView({
  dossier,
  activeDoctrineId,
  onSelectDoctrine,
  onOpenGallery,
}: {
  dossier: CodexFactionDossier;
  activeDoctrineId: string;
  onSelectDoctrine: (id: string) => void;
  onOpenGallery: (faction?: FactionId, unitId?: string) => void;
}) {
  const style = ACCENT_STYLES[dossier.id];
  const selectedDoctrine =
    dossier.doctrines.find((d) => d.id === activeDoctrineId) ?? dossier.doctrines[0];

  return (
    <div className="space-y-14 pb-16">
      {/* Chapter 01 — Overview */}
      <section id="codex-section-overview" className="scroll-mt-8 space-y-8">
        <ArchivalHeroPlate
          tab={dossier.id}
          catalogCode={dossier.catalogCode}
          title={dossier.title}
          kicker={dossier.kicker}
          caption={dossier.plateCaption}
        />

        {/* Accession Metadata Grid */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4 border-t border-b border-slate-800/90 py-5">
          {dossier.accession.map((item) => (
            <div key={item.label} className="space-y-1">
              <dt className="text-xs font-mono-hud text-slate-500">{item.label}</dt>
              <dd className="text-sm font-medium text-slate-100">{item.value}</dd>
            </div>
          ))}
        </dl>

        {/* Reading prose + side capability column */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-10 items-start">
          <div className="xl:col-span-8 space-y-5 max-w-[70ch]">
            <p className="text-lg text-slate-100 leading-relaxed font-medium">
              {dossier.leadSummary}
            </p>
            {dossier.overviewParagraphs.map((para, idx) => (
              <p
                key={idx}
                className={`text-[15px] text-slate-300 leading-[1.8] ${
                  idx === 0
                    ? 'first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:leading-none first-letter:text-slate-100'
                    : ''
                }`}
              >
                {para}
              </p>
            ))}

            {/* Centered editorial pull quote with hairline top/bottom dividers */}
            <blockquote className="my-8 py-6 border-t border-b border-slate-800/90 space-y-2 text-center">
              <p className="text-xl md:text-2xl italic text-slate-100 leading-snug text-balance">
                “{dossier.motto}”
              </p>
              <footer className="text-xs font-mono-hud text-slate-400">
                {dossier.mottoAttribution}
              </footer>
            </blockquote>
          </div>

          <aside className="xl:col-span-4 space-y-6 bg-[#0a101b] border border-slate-800/90 p-5">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-100">Naval Capability Index</h3>
              <p className="text-xs text-slate-400">
                Comparative doctrine profile across fleet roles.
              </p>
            </div>
            <DoctrineRadarBars dossier={dossier} />
            <div className="pt-4 border-t border-slate-800/80 space-y-3">
              <div>
                <h4 className="text-xs font-mono-hud text-slate-400 mb-1.5">Strengths</h4>
                <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed">
                  {dossier.strengths.map((s) => (
                    <li key={s}>— {s}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2">
                <h4 className="text-xs font-mono-hud text-slate-400 mb-1.5">Vulnerabilities</h4>
                <ul className="space-y-1.5 text-xs text-slate-400 leading-relaxed">
                  {dossier.vulnerabilities.map((v) => (
                    <li key={v}>— {v}</li>
                  ))}
                </ul>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* Chapter 02 — Historical Timeline */}
      <section id="codex-section-history" className="scroll-mt-8 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">02 · Faction History</div>
          <h3 className="text-2xl font-bold text-slate-50 text-balance">
            Chronology of {dossier.shortName}
          </h3>
          <p className="text-sm text-slate-400 max-w-[65ch]">
            Select any historical era below to inspect archival records from the founding age through the Forty-Eight-World War.
          </p>
        </div>
        <InteractiveTimeline events={dossier.timeline} tab={dossier.id} />
      </section>

      {/* Chapter 03 — Technological Doctrines */}
      <section id="codex-section-doctrine" className="scroll-mt-8 space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">03 · Technological Doctrines</div>
          <h3 className="text-2xl font-bold text-slate-50 text-balance">
            Engineering &amp; Combat Philosophy
          </h3>
          <p className="text-sm text-slate-400 max-w-[65ch]">
            Inspect each doctrine pillar to see its operational analysis, field deployment advice, and linked campaign technologies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {dossier.doctrines.map((doc) => {
            const isSelected = doc.id === selectedDoctrine.id;
            return (
              <button
                key={doc.id}
                type="button"
                data-testid={`codex-doctrine-${doc.id}`}
                onClick={() => {
                  audio.playUiClick(580);
                  onSelectDoctrine(doc.id);
                }}
                className={`text-left p-4 border cursor-pointer transition-colors duration-150 flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 ${
                  isSelected
                    ? `${style.subtleBg} ${style.border}`
                    : 'bg-[#090e18] border-slate-800/90 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono-hud">
                  <span className={isSelected ? style.text : 'text-slate-500'}>{doc.index}</span>
                  <span className="text-slate-500">{doc.discipline}</span>
                </div>
                <div className="text-sm font-semibold text-slate-100 leading-snug">
                  {doc.title}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{doc.summary}</p>
              </button>
            );
          })}
        </div>

        {selectedDoctrine && (
          <div className="border border-slate-800/90 bg-[#0a101b] p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-4 max-w-[68ch]">
              <div className="text-xs font-mono-hud text-slate-400">
                <span className={style.text}>Pillar {selectedDoctrine.index}</span>
                <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                <span>{selectedDoctrine.discipline}</span>
              </div>
              <h4 className="text-xl font-bold text-slate-50">{selectedDoctrine.title}</h4>
              <p className="text-[15px] text-slate-300 leading-[1.75]">{selectedDoctrine.analysis}</p>
              <div className="pt-3 border-t border-slate-800/80">
                <div className="text-xs font-mono-hud text-slate-500 mb-1">Field Application</div>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {selectedDoctrine.fieldApplication}
                </p>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-5 lg:border-l lg:border-slate-800/80 lg:pl-6">
              <div className="grid grid-cols-2 gap-4">
                {selectedDoctrine.metrics.map((m) => (
                  <div key={m.label}>
                    <div className="text-[11px] font-mono-hud text-slate-500">{m.label}</div>
                    <div className="mt-0.5 text-sm font-semibold text-slate-100 tabular-nums">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-slate-800/80 space-y-2">
                <div className="text-[11px] font-mono-hud text-slate-500">Linked Technologies</div>
                <ul className="space-y-1.5">
                  {selectedDoctrine.relatedTechIds.map((tid) => (
                    <li key={tid} className="text-xs text-slate-300 flex items-center gap-2">
                      <span className={style.text} aria-hidden="true">·</span>
                      <span>{getTechName(tid)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Chapter 04 — Key Figures & Chain of Command */}
      <section id="codex-section-command" className="scroll-mt-8 space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">04 · Command &amp; Leadership</div>
          <h3 className="text-2xl font-bold text-slate-50 text-balance">
            Notable Officers of {dossier.shortName}
          </h3>
          <p className="text-sm text-slate-400 max-w-[68ch]">{dossier.governanceNote}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {dossier.figures.map((fig) => (
            <article
              key={fig.id}
              className="border border-slate-800/90 bg-[#0a101b] flex flex-col overflow-hidden"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#070b14] border-b border-slate-800/80">
                <img
                  src={fig.portraitSrc}
                  alt={fig.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-top block"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-mono-hud text-slate-400">
                    <span className={style.text}>{fig.station}</span>
                  </div>
                  <h4 className="text-lg font-bold text-slate-50 leading-tight">{fig.name}</h4>
                  <div className="text-xs text-slate-400">{fig.title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed pt-1">{fig.bio}</p>
                </div>
                <p className="text-xs italic text-slate-400 border-t border-slate-800/80 pt-3">
                  “{fig.quote}”
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Chapter 05 — Signature Vessels */}
      <section id="codex-section-vessels" className="scroll-mt-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono-hud text-slate-500">05 · Naval Hull Archive</div>
            <h3 className="text-2xl font-bold text-slate-50 text-balance">
              Signature Vessels
            </h3>
            <p className="text-sm text-slate-400 max-w-[65ch]">
              Live 3D reference hulls pulled directly from the active shipyard registry. Select any vessel to inspect it in full 3D rotation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              audio.playUiClick();
              onOpenGallery(dossier.id);
            }}
            className="hud-btn px-4 py-2 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            View All {dossier.shortName} Hulls
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {dossier.vessels.map((v) => {
            const unit = UNITS[v.unitId];
            if (!unit) return null;
            return (
              <article
                key={v.unitId}
                className="border border-slate-800/90 bg-[#0a101b] flex flex-col overflow-hidden"
              >
                <CodexShipThumb unit={unit} accentHex={dossier.accentHex} />
                <div className="p-4 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono-hud text-slate-400">
                      {v.classification}
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                      <span className="capitalize">{unit.shipClass}</span>
                    </div>
                    <h4 className="text-base font-bold text-slate-50">{unit.name}</h4>
                    <p className="text-xs text-slate-300 leading-relaxed">{v.operationalNote}</p>
                    <p className="text-[11px] text-slate-500 italic">{v.historicalRecord}</p>
                  </div>

                  <div className="space-y-3">
                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800/80 text-xs font-mono-hud tabular-nums">
                      <div>
                        <span className="block text-[10px] text-slate-500">Shield</span>
                        <span className="text-slate-200">{unit.maxShield}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Armor</span>
                        <span className="text-slate-200">{unit.maxArmor}</span>
                      </div>
                      <div>
                        <span className="block text-[10px] text-slate-500">Hull</span>
                        <span className="text-slate-200">{unit.maxHull}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`codex-inspect-ship-${unit.id}`}
                      onClick={() => {
                        audio.playUiClick();
                        onOpenGallery(dossier.id, unit.id);
                      }}
                      className="w-full hud-btn py-2 px-3 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Inspect 3D Hull
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function OverviewArchiveView({
  onSelectFaction,
}: {
  onSelectFaction: (f: FactionId) => void;
}) {
  return (
    <div className="space-y-14 pb-16">
      {/* Chapter 01 — Survey */}
      <section id="codex-section-overview" className="scroll-mt-8 space-y-8">
        <ArchivalHeroPlate
          tab="overview"
          catalogCode={CODEX_OVERVIEW.catalogCode}
          title={CODEX_OVERVIEW.title}
          kicker={CODEX_OVERVIEW.kicker}
          caption={CODEX_OVERVIEW.plateCaption}
        />

        <div className="max-w-[72ch] space-y-5">
          {CODEX_OVERVIEW.leadParagraphs.map((para, idx) => (
            <p
              key={idx}
              className={`text-[15px] text-slate-300 leading-[1.8] ${
                idx === 0
                  ? 'first-letter:text-5xl first-letter:font-bold first-letter:float-left first-letter:mr-3 first-letter:leading-none first-letter:text-slate-100'
                  : ''
              }`}
            >
              {para}
            </p>
          ))}
        </div>

        <blockquote className="max-w-[68ch] py-6 border-t border-b border-slate-800/90 space-y-2">
          <p className="text-xl md:text-2xl italic text-slate-100 leading-snug text-balance">
            “{CODEX_OVERVIEW.epigraph}”
          </p>
          <footer className="text-xs font-mono-hud text-slate-400">
            {CODEX_OVERVIEW.epigraphSource}
          </footer>
        </blockquote>

        {/* Three Power Quick Dossier Switcher */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CODEX_FACTION_ORDER.map((fid) => {
            const d = CODEX_FACTIONS[fid];
            const style = ACCENT_STYLES[fid];
            return (
              <button
                key={fid}
                type="button"
                data-testid={`codex-open-dossier-${fid}`}
                onClick={() => {
                  audio.playUiClick();
                  onSelectFaction(fid);
                }}
                className="text-left border border-slate-800/90 bg-[#0a101b] hover:border-slate-500 p-5 flex flex-col justify-between gap-4 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-300"
              >
                <div className="space-y-2">
                  <div className={`text-xs font-mono-hud ${style.text}`}>{d.catalogCode}</div>
                  <h3 className="text-lg font-bold text-slate-50">{d.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{d.leadSummary}</p>
                </div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-200 pt-3 border-t border-slate-800/80">
                  <span>Open Dossier</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Chapter 02 — Unified Chronology */}
      <section id="codex-section-history" className="scroll-mt-8 space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">02 · Galactic Chronology</div>
          <h3 className="text-2xl font-bold text-slate-50">Path to the Forty-Eight-World War</h3>
        </div>
        <InteractiveTimeline events={CODEX_OVERVIEW.chronology} tab="overview" />
      </section>

      {/* Chapter 03 — Comparative Doctrine Matrix */}
      <section id="codex-section-doctrine" className="scroll-mt-8 space-y-5">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">03 · Comparative Analysis</div>
          <h3 className="text-2xl font-bold text-slate-50">Naval Doctrine Comparison</h3>
        </div>
        <div className="overflow-x-auto border border-slate-800/90 bg-[#0a101b]">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs font-mono-hud text-slate-400">
                <th className="py-3.5 px-4 font-medium w-1/5">Doctrine Dimension</th>
                <th className="py-3.5 px-4 font-medium text-amber-300 w-1/5">Thanaric Empire</th>
                <th className="py-3.5 px-4 font-medium text-emerald-300 w-1/5">Xyntaria Federation</th>
                <th className="py-3.5 px-4 font-medium text-sky-300 w-1/5">Vanati Directorate</th>
                <th className="py-3.5 px-4 font-medium text-orange-300 w-1/5">Dronos Crusaders</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {CODEX_OVERVIEW.doctrineComparison.map((row) => (
                <tr key={row.dimension}>
                  <td className="py-3.5 px-4 text-slate-400 font-medium">{row.dimension}</td>
                  <td className="py-3.5 px-4 text-slate-200">{row.thanaric}</td>
                  <td className="py-3.5 px-4 text-slate-200">{row.xyntaria}</td>
                  <td className="py-3.5 px-4 text-slate-200">{row.vanati}</td>
                  <td className="py-3.5 px-4 text-slate-200">{row.dronos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Chapter 04 — Strategic World Gazetteer */}
      <section id="codex-section-command" className="scroll-mt-8 space-y-5">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">04 · Strategic Gazetteer</div>
          <h3 className="text-2xl font-bold text-slate-50">Key Worlds of the Expanse</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {CODEX_OVERVIEW.keyWorlds.map((w) => {
            const sector = SECTOR_BY_ID[w.sectorId];
            if (!sector) return null;
            return (
              <div
                key={w.sectorId}
                className="border border-slate-800/90 bg-[#0a101b] p-5 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="text-base font-bold text-slate-50">{sector.name}</h4>
                  <span className="text-xs font-mono-hud tabular-nums text-slate-400">
                    +{sector.income} cr/s · {sector.buildSlots} slots
                  </span>
                </div>
                <div className="text-xs font-mono-hud text-slate-500">{w.contestedBy}</div>
                <p className="text-xs text-slate-300 leading-relaxed">{w.strategicSignificance}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Chapter 05 — Universal 5-Tier Admiral Commission Ladder */}
      <section id="codex-section-vessels" className="scroll-mt-8 space-y-5">
        <div className="space-y-1">
          <div className="text-xs font-mono-hud text-slate-500">05 · Cycle 254 Reforms</div>
          <h3 className="text-2xl font-bold text-slate-50">The Five-Tier Commission Ladder</h3>
          <p className="text-sm text-slate-400 max-w-[70ch]">{CODEX_OVERVIEW.commandHierarchyNote}</p>
        </div>

        <div className="overflow-x-auto border border-slate-800/90 bg-[#0a101b]">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-800 text-xs font-mono-hud text-slate-400">
                <th className="py-3 px-4 font-medium">Rank</th>
                <th className="py-3 px-4 font-medium">Commission Tier</th>
                <th className="py-3 px-4 font-medium text-right">Hire Cost</th>
                <th className="py-3 px-4 font-medium text-right">Command Cap</th>
                <th className="py-3 px-4 font-medium text-right">Morale Bonus</th>
                <th className="py-3 px-4 font-medium">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm tabular-nums">
              {CODEX_RANK_LADDER.map((rank) => (
                <tr key={rank.role}>
                  <td className="py-3 px-4 font-mono-hud text-slate-400">Tier {rank.tier}</td>
                  <td className="py-3 px-4 font-semibold" style={{ color: rank.accentColor }}>
                    {rank.label}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-hud text-slate-200">
                    {rank.hireCost} cr
                  </td>
                  <td className="py-3 px-4 text-right font-mono-hud text-slate-200">
                    {rank.maxCommandPoints} pts
                  </td>
                  <td className="py-3 px-4 text-right font-mono-hud text-slate-200">
                    +{rank.moraleBonus}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-400">
                    {rank.defaultUnlocked ? 'Available at campaign start' : `Tech Tree (Tier ${rank.tier - 1})`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function CodexScreen({
  initialTab = 'overview',
  initialGalleryFilter = 'all',
  initialGalleryUnitId,
  onBack,
}: CodexScreenProps) {
  const [activeTab, setActiveTab] = useState<CodexViewTab>(initialTab);
  const [activeChapter, setActiveChapter] = useState<CodexChapterId>('overview');
  const [galleryFilter, setGalleryFilter] = useState<'all' | FactionId>(initialGalleryFilter);
  const [selectedShipId, setSelectedShipId] = useState<string>(
    initialGalleryUnitId && UNITS[initialGalleryUnitId] ? initialGalleryUnitId : 'mars',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [readProgress, setReadProgress] = useState(0);
  const [selectedDoctrineByFaction, setSelectedDoctrineByFaction] = useState<Record<FactionId, string>>({
    thanaric: CODEX_FACTIONS.thanaric.doctrines[0].id,
    xyntaria: CODEX_FACTIONS.xyntaria.doctrines[0].id,
    vanati: CODEX_FACTIONS.vanati.doctrines[0].id,
    dronos: CODEX_FACTIONS.dronos.doctrines[0].id,
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const searchResults = useMemo(() => searchCodexEntries(searchQuery), [searchQuery]);

  const chapters: { id: CodexChapterId; index: string; label: string }[] =
    activeTab === 'overview'
      ? [
          { id: 'overview', index: '01', label: 'Expanse Survey' },
          { id: 'history', index: '02', label: 'Galactic Chronology' },
          { id: 'doctrine', index: '03', label: 'Doctrine Matrix' },
          { id: 'command', index: '04', label: 'Strategic Worlds' },
          { id: 'vessels', index: '05', label: 'Commission Ladder' },
        ]
      : [
          { id: 'overview', index: '01', label: 'Overview & Profile' },
          { id: 'history', index: '02', label: 'Historical Timeline' },
          { id: 'doctrine', index: '03', label: 'Tech Doctrines' },
          { id: 'command', index: '04', label: 'Command & Figures' },
          { id: 'vessels', index: '05', label: 'Signature Vessels' },
        ];

  const jumpToChapter = (chapterId: CodexChapterId) => {
    setActiveChapter(chapterId);
    const container = scrollRef.current;
    const el = container?.querySelector(`#codex-section-${chapterId}`) as HTMLElement | null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const switchTab = (next: CodexViewTab, chapter: CodexChapterId = 'overview') => {
    setActiveTab(next);
    setActiveChapter(chapter);
    if (next === 'ships') {
      setReadProgress(0);
      return;
    }
    requestAnimationFrame(() => {
      if (chapter === 'overview') {
        scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
      } else {
        jumpToChapter(chapter);
      }
    });
  };

  const openShipsInGallery = (fac?: FactionId, unitId?: string) => {
    const nextFilter: 'all' | FactionId = fac ?? 'all';
    setGalleryFilter(nextFilter);
    if (unitId && UNITS[unitId]) {
      setSelectedShipId(unitId);
    } else if (fac && UNITS[selectedShipId]?.faction !== fac) {
      const defaultByFaction: Record<FactionId, string> = {
        thanaric: 'mars',
        xyntaria: 'resolute',
        vanati: 'sovereign',
        dronos: 'drn_30_monolith',
      };
      setSelectedShipId(defaultByFaction[fac]);
    }
    switchTab('ships');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (e.key === 'Escape') {
        if (searchQuery) {
          setSearchQuery('');
        } else {
          onBack();
        }
        return;
      }
      if (isTyping) return;
      if (e.key === '1') switchTab('overview');
      if (e.key === '2') switchTab('thanaric');
      if (e.key === '3') switchTab('xyntaria');
      if (e.key === '4') switchTab('vanati');
      if (e.key === '5') switchTab('dronos');
      if (e.key === '6') switchTab('ships');
      if (e.key === '/' && activeTab !== 'ships') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack, searchQuery, activeTab]);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
    setReadProgress(Math.min(100, Math.round((el.scrollTop / maxScroll) * 100)));

    const sectionIds: CodexChapterId[] = ['overview', 'history', 'doctrine', 'command', 'vessels'];
    const viewportOffset = el.scrollTop + 140;
    let current: CodexChapterId = 'overview';
    for (const sid of sectionIds) {
      const sec = el.querySelector(`#codex-section-${sid}`) as HTMLElement | null;
      if (sec && sec.offsetTop <= viewportOffset) {
        current = sid;
      }
    }
    setActiveChapter(current);
  };

  const activeStyle =
    activeTab === 'ships' ? ACCENT_STYLES.overview : ACCENT_STYLES[activeTab];

  return (
    <div
      className="fixed inset-0 z-30 bg-[#06090f] text-slate-100 flex flex-col overflow-hidden"
      data-testid="codex-screen"
    >
      {/* Clean 3-zone top bar */}
      <header className="relative flex items-center justify-between gap-3 sm:gap-6 px-3 sm:px-6 py-3 sm:py-3.5 border-b border-slate-800/90 bg-[#090e17] shrink-0">
        {/* Zone 1: Back + Wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          <button
            type="button"
            data-testid="codex-back-btn"
            onClick={() => {
              audio.playUiClick();
              onBack();
            }}
            className="hud-btn px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h1 className="text-base sm:text-lg font-bold tracking-wide text-slate-50 whitespace-nowrap shrink-0">
            <span className="sm:hidden">Codex &amp; Ships</span>
            <span className="hidden sm:inline">Codex &amp; Ship Gallery</span>
          </h1>
        </div>

        {/* Zone 2: Clean single-line navigation tabs */}
        <nav
          aria-label="Codex and ship registry sections"
          className="hidden md:flex items-center gap-5 lg:gap-6 overflow-x-auto hud-scroll"
        >
          {(
            [
              { id: 'overview', label: 'Erebus Archive' },
              { id: 'thanaric', label: 'Thanaric Empire' },
              { id: 'xyntaria', label: 'Xyntaria Federation' },
              { id: 'vanati', label: 'Vanati Directorate' },
              { id: 'dronos', label: 'Dronos Crusaders' },
              { id: 'ships', label: 'Ship Gallery' },
            ] as { id: CodexViewTab; label: string }[]
          ).map((item) => {
            const isActive = activeTab === item.id;
            const tabStyle =
              item.id === 'ships'
                ? { text: 'text-sky-300', border: 'border-sky-400' }
                : ACCENT_STYLES[item.id];
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`codex-tab-${item.id}`}
                onClick={() => {
                  audio.playUiClick();
                  if (item.id === 'ships') {
                    openShipsInGallery(
                      activeTab !== 'overview' && activeTab !== 'ships' ? activeTab : galleryFilter === 'all' ? undefined : galleryFilter,
                    );
                  } else {
                    switchTab(item.id);
                  }
                }}
                className={`py-1.5 text-sm font-medium border-b-2 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-slate-300 ${
                  isActive
                    ? `${tabStyle.text} ${tabStyle.border}`
                    : 'text-slate-400 border-transparent hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single contextual quick action */}
        <div className="flex items-center shrink-0">
          {activeTab === 'ships' ? (
            <button
              type="button"
              data-testid="codex-open-archive-btn"
              onClick={() => {
                audio.playUiClick();
                switchTab(galleryFilter === 'all' ? 'overview' : galleryFilter);
              }}
              className="hud-btn px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {galleryFilter === 'all' ? 'Erebus Archive' : 'Faction Dossier'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              data-testid="codex-open-gallery-btn"
              onClick={() => {
                audio.playUiClick();
                openShipsInGallery(activeTab === 'overview' ? undefined : activeTab);
              }}
              className="hud-btn px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs font-medium flex items-center gap-1 sm:gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              Ship Gallery
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Reading progress hairline */}
        {activeTab !== 'ships' && (
          <div className="absolute bottom-0 inset-x-0 h-[2px] bg-transparent pointer-events-none">
            <div
              className={`h-full transition-all duration-100 ${activeStyle.bar}`}
              style={{ width: `${readProgress}%` }}
            />
          </div>
        )}
      </header>

      {/* Mobile tab strip */}
      <div className="flex md:hidden items-center gap-2 px-3 py-2 border-b border-slate-800/80 bg-[#080d16] overflow-x-auto hud-scroll shrink-0">
        {(
          [
            { id: 'overview', label: 'Archive' },
            { id: 'thanaric', label: 'Thanaric' },
            { id: 'xyntaria', label: 'Xyntaria' },
            { id: 'vanati', label: 'Vanati' },
            { id: 'dronos', label: 'Dronos' },
            { id: 'ships', label: 'Ship Gallery' },
          ] as { id: CodexViewTab; label: string }[]
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              audio.playUiClick();
              if (item.id === 'ships') {
                openShipsInGallery(
                  activeTab !== 'overview' && activeTab !== 'ships' ? activeTab : galleryFilter === 'all' ? undefined : galleryFilter,
                );
              } else {
                switchTab(item.id);
              }
            }}
            className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 border cursor-pointer ${
              activeTab === item.id
                ? 'bg-slate-200 text-slate-950 border-white'
                : 'text-slate-300 border-slate-700 bg-slate-900/60'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Main Content */}
      {activeTab === 'ships' ? (
        <ShipGalleryContent
          filter={galleryFilter}
          onFilterChange={setGalleryFilter}
          selectedId={selectedShipId}
          onSelectUnit={setSelectedShipId}
          onOpenFactionDossier={(fac) => switchTab(fac, 'overview')}
        />
      ) : (
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Rail: Search + Chapter Index */}
        <aside className="hidden lg:flex flex-col w-72 shrink-0 border-r border-slate-800/90 bg-[#080c14] p-5 gap-6 overflow-y-auto hud-scroll">
          {/* Search input */}
          <div className="space-y-2">
            <label htmlFor="codex-search" className="text-xs font-mono-hud text-slate-400">
              Search Archives
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                id="codex-search"
                data-testid="codex-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Lore, ships, eras..."
                className="w-full bg-[#0d1421] border border-slate-800 focus:border-slate-500 focus:outline-none text-xs text-slate-100 placeholder-slate-500 pl-8 pr-8 py-2.5"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {searchQuery.trim() ? (
            <div className="space-y-3">
              <div className="text-xs font-mono-hud text-slate-500 tabular-nums">
                {searchResults.length} matching {searchResults.length === 1 ? 'entry' : 'entries'}
              </div>
              {searchResults.length === 0 ? (
                <p className="text-xs text-slate-400 leading-relaxed">
                  No archival records match “{searchQuery}”. Try searching for a faction name, ship class, or star sector.
                </p>
              ) : (
                <div className="space-y-2">
                  {searchResults.slice(0, 14).map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      data-testid={`codex-search-result-${res.id}`}
                      onClick={() => {
                        audio.playUiClick();
                        const targetChapter: CodexChapterId =
                          res.chapter === 'worlds' ? 'command' : res.chapter;
                        switchTab(res.tab, targetChapter);
                        setSearchQuery('');
                      }}
                      className="w-full text-left p-2.5 border border-slate-800/90 bg-[#0b111d] hover:border-slate-500 transition-colors cursor-pointer space-y-0.5"
                    >
                      <div className="text-[10px] font-mono-hud text-slate-400">
                        {res.factionLabel}
                        <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                        {res.category}
                      </div>
                      <div className="text-xs font-semibold text-slate-100 truncate">
                        {res.title}
                      </div>
                      <div className="text-[11px] text-slate-400 line-clamp-2 leading-snug">
                        {res.snippet}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <nav aria-label="Dossier chapters" className="space-y-1">
              <div className="text-xs font-mono-hud text-slate-500 mb-3">Contents</div>
              {chapters.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    data-testid={`codex-chapter-${ch.id}`}
                    onClick={() => {
                      audio.playUiClick();
                      jumpToChapter(ch.id);
                    }}
                    className={`w-full text-left px-3 py-2.5 text-xs flex items-center gap-3 border transition-colors cursor-pointer ${
                      isActive
                        ? `${activeStyle.subtleBg} ${activeStyle.border} text-slate-50 font-semibold`
                        : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-slate-900/50'
                    }`}
                  >
                    <span className="font-mono-hud tabular-nums text-slate-500">{ch.index}</span>
                    <span className="truncate">{ch.label}</span>
                  </button>
                );
              })}
            </nav>
          )}

          <div className="mt-auto pt-4 border-t border-slate-800/80 text-[11px] text-slate-500 leading-relaxed">
            Shortcuts: Keys 1–6 switch archives &amp; Ship Gallery · Press / to search · Esc returns.
          </div>
        </aside>

        {/* Right Scrollable Editorial Canvas */}
        <main
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto hud-scroll px-4 py-5 sm:px-6 sm:py-8 md:px-10 lg:px-14"
        >
          <div className="max-w-[1100px] mx-auto">
            {activeTab === 'overview' ? (
              <OverviewArchiveView
                onSelectFaction={(fid) => switchTab(fid, 'overview')}
              />
            ) : (
              <FactionDossierView
                dossier={CODEX_FACTIONS[activeTab]}
                activeDoctrineId={selectedDoctrineByFaction[activeTab]}
                onSelectDoctrine={(id) =>
                  setSelectedDoctrineByFaction((prev) => ({
                    ...prev,
                    [activeTab]: id,
                  }))
                }
                onOpenGallery={openShipsInGallery}
              />
            )}
          </div>
        </main>
      </div>
      )}
    </div>
  );
}
