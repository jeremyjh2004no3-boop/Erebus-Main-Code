import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coins,
  HardDrive,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { FactionId } from '../data/types';
import { FACTIONS } from '../data/factions';
import {
  type CampaignSlotIndex,
  type CampaignSlotSummary,
} from '../engine/campaign';
import { audio } from '../engine/audio';

export type SaveSlotsMode = 'continue' | 'manage';

interface SaveSlotsModalProps {
  open: boolean;
  mode: SaveSlotsMode;
  slots: CampaignSlotSummary[];
  activeSlot: CampaignSlotIndex;
  onClose: () => void;
  onLoadSlot: (slot: CampaignSlotIndex) => void;
  onSaveSlot?: (slot: CampaignSlotIndex) => void;
  onStartNewInSlot?: (slot: CampaignSlotIndex) => void;
  onDeleteSlot: (slot: CampaignSlotIndex) => void;
}

const FACTION_ACCENT: Record<FactionId, { bar: string; text: string; badge: string }> = {
  thanaric: {
    bar: 'border-l-amber-400',
    text: 'text-amber-300',
    badge: 'bg-red-950/60 border-red-500/40 text-amber-200',
  },
  xyntaria: {
    bar: 'border-l-emerald-400',
    text: 'text-emerald-300',
    badge: 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200',
  },
  vanati: {
    bar: 'border-l-sky-400',
    text: 'text-sky-300',
    badge: 'bg-sky-950/60 border-sky-500/40 text-sky-200',
  },
  dronos: {
    bar: 'border-l-orange-400',
    text: 'text-orange-300',
    badge: 'bg-orange-950/60 border-orange-500/40 text-orange-200',
  },
  kurax: {
    bar: 'border-l-purple-400',
    text: 'text-purple-300',
    badge: 'bg-purple-950/60 border-purple-500/40 text-purple-200',
  },
};

function formatElapsed(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const rem = total % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatTimestamp(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const SaveSlotsModal: React.FC<SaveSlotsModalProps> = ({
  open,
  mode,
  slots,
  activeSlot,
  onClose,
  onLoadSlot,
  onSaveSlot,
  onStartNewInSlot,
  onDeleteSlot,
}) => {
  const [confirmDelete, setConfirmDelete] = useState<CampaignSlotIndex | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState<CampaignSlotIndex | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmDelete(null);
      setConfirmOverwrite(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (confirmDelete !== null || confirmOverwrite !== null) {
          setConfirmDelete(null);
          setConfirmOverwrite(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, confirmDelete, confirmOverwrite, onClose]);

  if (!open) return null;

  const occupiedCount = slots.filter((s) => !s.empty).length;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(3, 6, 12, 0.86)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Campaign Save Slots"
      data-testid="save-slots-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl flex flex-col rounded-xl border border-slate-700/85 bg-[#0a0f1a] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-[#0f1625]">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold tracking-[0.18em] uppercase text-slate-100 leading-tight">
                {mode === 'manage' ? 'Campaign Save Slots' : 'Select Campaign'}
              </h2>
              <div className="text-[10px] font-mono-hud text-slate-400 tracking-wider mt-0.5">
                {occupiedCount} / {slots.length} Slots Occupied
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close save slots"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Slots Grid */}
        <div className="p-4 sm:p-5 grid grid-cols-1 gap-3">
          {slots.map((slot) => {
            const isActive = mode === 'manage' && slot.slot === activeSlot;
            const isDeleting = confirmDelete === slot.slot;
            const isOverwriting = confirmOverwrite === slot.slot;
            const accent = slot.playerFaction ? FACTION_ACCENT[slot.playerFaction] : null;
            const factionName = slot.playerFaction ? FACTIONS[slot.playerFaction].name : '';

            return (
              <div
                key={slot.slot}
                data-testid={`save-slot-card-${slot.slot}`}
                className={`relative rounded-lg border transition-colors ${
                  slot.empty
                    ? 'border-dashed border-slate-700/80 bg-[#0c121e]/70'
                    : `border-slate-700/90 border-l-4 ${accent?.bar ?? 'border-l-slate-500'} bg-[#0f1625]/92`
                } ${isActive ? 'ring-1 ring-amber-400/50' : ''} p-4`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Left: Slot Info */}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[11px] font-mono-hud font-bold uppercase tracking-[0.16em] text-slate-300">
                        Slot {slot.slot + 1}
                      </span>
                      {isActive && (
                        <span className="px-1.5 py-0.5 rounded border border-amber-400/50 bg-amber-500/15 text-[9px] font-mono-hud font-bold uppercase tracking-wider text-amber-200">
                          Active
                        </span>
                      )}
                      {!slot.empty && slot.playerFaction && (
                        <>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${accent?.badge}`}>
                            {factionName}
                          </span>
                          <span className="text-[10px] font-mono-hud uppercase tracking-wider text-slate-400">
                            {slot.difficulty}
                          </span>
                          {slot.winner && (
                            <span
                              className={`px-1.5 py-0.5 rounded border text-[9px] font-mono-hud font-bold uppercase tracking-wider ${
                                slot.winner === slot.playerFaction
                                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                                  : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                              }`}
                            >
                              {slot.winner === slot.playerFaction ? 'Victory' : 'Defeat'}
                            </span>
                          )}
                        </>
                      )}
                      {slot.empty && (
                        <span className="text-xs text-slate-500 font-medium">Empty Campaign Slot</span>
                      )}
                    </div>

                    {!slot.empty && (
                      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono-hud tabular-nums text-slate-300">
                        <span>
                          Sectors <strong className="text-slate-100">{slot.sectorsOwned}</strong>/{slot.totalSectors}
                        </span>
                        <span>
                          Fleets <strong className="text-slate-100">{slot.fleetsCount}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Coins className="w-3 h-3 text-amber-400" />
                          <strong className="text-slate-100">{slot.credits.toLocaleString()}</strong>
                          <span className="text-slate-500">·</span>
                          <strong className="text-sky-300">{slot.alloys.toLocaleString()}</strong> Al
                        </span>
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Clock className="w-3 h-3" />
                          {formatElapsed(slot.elapsedTime)}
                        </span>
                        <span className="text-slate-500">
                          Saved {formatTimestamp(slot.autosaveTimestamp)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    {isDeleting ? (
                      <>
                        <span className="text-[10px] font-mono-hud uppercase text-rose-300">Delete slot?</span>
                        <button
                          type="button"
                          data-testid={`save-slot-confirm-delete-${slot.slot}`}
                          onClick={() => {
                            audio.playUiClick(340);
                            setConfirmDelete(null);
                            onDeleteSlot(slot.slot);
                          }}
                          className="px-2.5 py-1.5 rounded border border-rose-500 bg-rose-600/85 hover:bg-rose-500 text-white text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : isOverwriting ? (
                      <>
                        <span className="text-[10px] font-mono-hud uppercase text-amber-300">Overwrite?</span>
                        <button
                          type="button"
                          data-testid={`save-slot-confirm-overwrite-${slot.slot}`}
                          onClick={() => {
                            audio.playOrderConfirm();
                            setConfirmOverwrite(null);
                            onSaveSlot?.(slot.slot);
                          }}
                          className="px-2.5 py-1.5 rounded border border-amber-400 bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Overwrite
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmOverwrite(null)}
                          className="px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-300 text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    ) : slot.empty ? (
                      <>
                        {mode === 'manage' && onSaveSlot ? (
                          <button
                            type="button"
                            data-testid={`save-slot-save-${slot.slot}`}
                            onClick={() => {
                              audio.playOrderConfirm();
                              onSaveSlot(slot.slot);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-emerald-500/55 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-100 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                          >
                            <Save className="w-3.5 h-3.5" /> Save Here
                          </button>
                        ) : onStartNewInSlot ? (
                          <button
                            type="button"
                            data-testid={`save-slot-new-${slot.slot}`}
                            onClick={() => {
                              audio.playUiClick();
                              onStartNewInSlot(slot.slot);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-slate-600 bg-slate-800/80 hover:border-amber-400/70 hover:text-amber-100 text-slate-200 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" /> New Campaign
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {mode === 'manage' && onSaveSlot && (
                          <button
                            type="button"
                            data-testid={`save-slot-save-${slot.slot}`}
                            onClick={() => {
                              if (isActive) {
                                audio.playOrderConfirm();
                                onSaveSlot(slot.slot);
                              } else {
                                audio.playUiClick();
                                setConfirmDelete(null);
                                setConfirmOverwrite(slot.slot);
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded border text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                              isActive
                                ? 'border-emerald-500/55 bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-100'
                                : 'border-slate-700 bg-slate-900 hover:border-amber-400/70 text-slate-200'
                            }`}
                          >
                            {isActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                            {isActive ? 'Save' : 'Save Here'}
                          </button>
                        )}
                        <button
                          type="button"
                          data-testid={`save-slot-load-${slot.slot}`}
                          onClick={() => {
                            audio.unlock();
                            audio.playOrderConfirm();
                            onLoadSlot(slot.slot);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-amber-400/70 bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 text-[11px] font-bold uppercase tracking-wider cursor-pointer transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Load
                        </button>
                        <button
                          type="button"
                          data-testid={`save-slot-delete-${slot.slot}`}
                          onClick={() => {
                            audio.playUiClick(400);
                            setConfirmOverwrite(null);
                            setConfirmDelete(slot.slot);
                          }}
                          aria-label={`Delete slot ${slot.slot + 1}`}
                          className="p-2 rounded border border-slate-700/80 bg-slate-900/80 hover:border-rose-500/70 hover:bg-rose-950/50 text-slate-400 hover:text-rose-200 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-2.5 border-t border-slate-800/80 bg-[#080d16] flex items-center justify-between text-[10px] font-mono-hud text-slate-500">
          <span>
            {mode === 'manage'
              ? 'Autosave updates the active slot every 20 seconds.'
              : 'All 3 campaigns are stored independently in your browser.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white uppercase tracking-wider cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
