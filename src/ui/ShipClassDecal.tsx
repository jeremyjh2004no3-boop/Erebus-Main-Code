import { TACTICAL_DECALS, resolveUnitTacticalDecal, type TacticalDecalId } from '../data/shipClassDecals';
import type { UnitDef } from '../data/types';

export interface ShipClassDecalProps {
  unit?: Pick<UnitDef, 'id' | 'shipClass' | 'role' | 'name' | 'isCommandShip'>;
  decalId?: TacticalDecalId;
  size?: number;
  color?: string;
  showCode?: boolean;
  className?: string;
}

export function ShipClassDecal({
  unit,
  decalId,
  size = 20,
  color = '#f0a938',
  showCode = false,
  className = '',
}: ShipClassDecalProps) {
  const resolvedId = decalId ?? (unit ? resolveUnitTacticalDecal(unit) : 'cap');
  const spec = TACTICAL_DECALS[resolvedId];

  return (
    <span
      className={`inline-flex flex-col items-center justify-center shrink-0 select-none ${className}`}
      title={`${spec.label} (${spec.code})`}
      data-decal-id={spec.id}
    >
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        className="block"
        aria-hidden="true"
      >
        {spec.shapes.map((shape, idx) => {
          if (shape.mode === 'stroke') {
            return (
              <path
                key={idx}
                d={shape.d}
                fill="none"
                stroke={color}
                strokeWidth={shape.strokeWidth ?? 1.6}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={shape.opacity ?? 1}
              />
            );
          }
          return (
            <path
              key={idx}
              d={shape.d}
              fill={color}
              fillRule={shape.mode === 'evenodd' ? 'evenodd' : 'nonzero'}
              opacity={shape.opacity ?? 1}
            />
          );
        })}
      </svg>
      {showCode && (
        <span
          className="text-[7.5px] font-mono-hud font-bold tracking-wider leading-none mt-0.5"
          style={{ color }}
        >
          {spec.code}
        </span>
      )}
    </span>
  );
}
