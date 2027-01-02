import type { CampaignState } from '../data/types';
import { GALAXY_SECTORS, getSectorSystemPos, SECTOR_BY_ID } from '../data/galaxy';
import { computeSectorVisibility, isEnemyFleetVisible } from '../engine/rules';

interface SystemMinimapProps {
  campaign: CampaignState;
  targetingFleetId: string | null;
  onFocusSector: (sectorId: string) => void;
}

const SIZE = 168;
const PAD = 14;
const WORLD_SPAN = 555; // covers roughly -520..+520 across all 46 worlds

function mapCoord(x: number, z: number) {
  const half = (SIZE - PAD * 2) / 2;
  const cx = SIZE / 2 + (x / WORLD_SPAN) * half;
  const cy = SIZE / 2 + (z / WORLD_SPAN) * half;
  return { cx, cy };
}

export function SystemMinimap({ campaign, targetingFleetId, onFocusSector }: SystemMinimapProps) {
  const pf = campaign.playerFaction;
  const intel = computeSectorVisibility(campaign, pf);
  const drawnEdges = new Set<string>();

  const targetFleet = targetingFleetId
    ? campaign.fleets.find((f) => f.id === targetingFleetId)
    : null;
  const targetOriginNeighbors = targetFleet && !targetFleet.movingToSectorId
    ? new Set(SECTOR_BY_ID[targetFleet.sectorId]?.neighbors ?? [])
    : new Set<string>();

  const showSecretWormhole = pf === 'kurax' || Boolean(campaign.sectors?.kurax_wormhole?.owner);
  const visibleSectors = GALAXY_SECTORS.filter(
    (sec) => !sec.hiddenUnlessDevMode || showSecretWormhole
  );
  const visibleIdSet = new Set(visibleSectors.map((s) => s.id));

  return (
    <div className="border border-slate-700/80 bg-[#060b14]/90 p-1.5 select-none">
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="block"
        aria-label="Star system minimap"
      >
        {/* Orbital rings */}
        {[28, 52, 72].map((r) => (
          <circle
            key={r}
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            fill="none"
            stroke="rgba(100,116,139,0.2)"
            strokeWidth={0.75}
            strokeDasharray="2 3"
          />
        ))}

        {/* Hyperlane edges (dimmed in fog-of-war) */}
        {visibleSectors.map((sec) => {
          const p1 = getSectorSystemPos(sec.id);
          const a = mapCoord(p1.x, p1.z);
          return sec.neighbors.map((nid) => {
            if (!visibleIdSet.has(nid)) return null;
            const key = sec.id < nid ? `${sec.id}_${nid}` : `${nid}_${sec.id}`;
            if (drawnEdges.has(key)) return null;
            drawnEdges.add(key);
            const p2 = getSectorSystemPos(nid);
            const b = mapCoord(p2.x, p2.z);
            const isHighlighted =
              targetFleet &&
              ((targetFleet.sectorId === sec.id && targetOriginNeighbors.has(nid)) ||
                (targetFleet.sectorId === nid && targetOriginNeighbors.has(sec.id)));
            const visA = intel.visibility[sec.id] === 'visible';
            const visB = intel.visibility[nid] === 'visible';
            const laneStroke = isHighlighted
              ? '#34d399'
              : visA && visB
                ? 'rgba(148,163,184,0.48)'
                : visA || visB
                  ? 'rgba(100,116,139,0.28)'
                  : 'rgba(51,65,85,0.24)';
            return (
              <line
                key={key}
                x1={a.cx}
                y1={a.cy}
                x2={b.cx}
                y2={b.cy}
                stroke={laneStroke}
                strokeWidth={isHighlighted ? 1.6 : 0.85}
              />
            );
          });
        })}

        {/* Central Star */}
        <circle cx={SIZE / 2} cy={SIZE / 2} r={4.2} fill="#ffd57a" />
        <circle cx={SIZE / 2} cy={SIZE / 2} r={7.5} fill="rgba(255,196,90,0.2)" />

        {/* Sector Nodes */}
        {visibleSectors.map((sec) => {
          const pos = getSectorSystemPos(sec.id);
          const { cx, cy } = mapCoord(pos.x, pos.z);
          const state = campaign.sectors[sec.id];
          const vis = intel.visibility[sec.id] ?? 'unexplored';
          const isSensorSource = intel.sensorSources.has(sec.id);
          const isSelected = campaign.selectedSectorId === sec.id;
          const isValidTarget = targetOriginNeighbors.has(sec.id);

          let color = '#1e293b';
          if (vis === 'visible') {
            color =
              state?.owner === 'thanaric'
                ? '#ef4444'
                : state?.owner === 'xyntaria'
                  ? '#22c55e'
                  : state?.owner === 'dronos'
                    ? '#ff7a1a'
                    : state?.owner === 'kurax'
                      ? '#a855f7'
                      : state?.owner === 'vanati'
                        ? '#3b82f6'
                        : '#94a3b8';
          } else if (vis === 'shrouded') {
            color =
              state?.owner === 'thanaric'
                ? '#7f1d1d'
                : state?.owner === 'xyntaria'
                  ? '#14532d'
                  : state?.owner === 'dronos'
                    ? '#7c2d12'
                    : state?.owner === 'kurax'
                      ? '#581c87'
                      : state?.owner === 'vanati'
                        ? '#1e3a8a'
                        : '#475569';
          }

          const hasPlayerFleet = campaign.fleets.some(
            (f) => f.faction === pf && f.sectorId === sec.id && !f.movingToSectorId && f.ships.length > 0
          );
          const hasEnemyFleet = campaign.fleets.some(
            (f) =>
              f.faction !== pf &&
              f.sectorId === sec.id &&
              !f.movingToSectorId &&
              f.ships.length > 0 &&
              isEnemyFleetVisible(f, pf, intel)
          );
          return (
            <g
              key={sec.id}
              onClick={() => onFocusSector(sec.id)}
              className="cursor-pointer"
            >
              {isSensorSource && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={7.2}
                  fill="none"
                  stroke={
                    pf === 'thanaric'
                      ? 'rgba(251,191,36,0.42)'
                      : pf === 'xyntaria'
                        ? 'rgba(52,211,153,0.48)'
                        : pf === 'dronos'
                          ? 'rgba(234,108,36,0.50)'
                          : pf === 'kurax'
                            ? 'rgba(192,132,252,0.50)'
                            : 'rgba(56,189,248,0.42)'
                  }
                  strokeWidth={0.75}
                  strokeDasharray="2 2"
                />
              )}
              {isSelected && (
                <circle cx={cx} cy={cy} r={5.0} fill="none" stroke="#ffffff" strokeWidth={1.1} />
              )}
              {isValidTarget && (
                <circle cx={cx} cy={cy} r={4.4} fill="none" stroke="#34d399" strokeWidth={1.0} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={vis === 'unexplored' ? 1.9 : 2.35}
                fill={color}
                stroke={vis === 'visible' ? '#0a0f18' : '#0f172a'}
                strokeWidth={0.65}
              />
              {hasPlayerFleet && (
                <circle cx={cx - 3.2} cy={cy - 3.2} r={1.45} fill="#fde047" />
              )}
              {hasEnemyFleet && (
                <circle cx={cx + 3.2} cy={cy - 3.2} r={1.45} fill="#f87171" />
              )}
            </g>
          );
        })}

        {/* Moving Fleet Markers (enemy fleets strictly hidden unless revealed by live sensors / outposts) */}
        {campaign.fleets
          .filter((f) => Boolean(f.movingToSectorId) && f.ships.length > 0 && isEnemyFleetVisible(f, pf, intel))
          .map((f) => {
            const origin = getSectorSystemPos(f.originSectorId ?? f.sectorId);
            const dest = getSectorSystemPos(f.movingToSectorId!);
            const t = Math.max(0, Math.min(1, f.travelProgress));
            const mx = origin.x + (dest.x - origin.x) * t;
            const mz = origin.z + (dest.z - origin.z) * t;
            const { cx, cy } = mapCoord(mx, mz);
            return (
              <rect
                key={f.id}
                x={cx - 2}
                y={cy - 2}
                width={4}
                height={4}
                transform={`rotate(45 ${cx} ${cy})`}
                fill={f.faction === pf ? '#fde047' : '#ef4444'}
                stroke="#000"
                strokeWidth={0.5}
              />
            );
          })}
      </svg>
      <div className="flex items-center justify-between px-1 pt-1 text-[9px] font-mono-hud uppercase tracking-wider text-slate-400">
        <span>System Map</span>
        <span>Sensors Active</span>
      </div>
    </div>
  );
}
