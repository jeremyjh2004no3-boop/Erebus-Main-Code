import { useState } from 'react';
import type { FactionId, StructureDef } from '../data/types';

export function StructureThumbnail({
  structureId,
  name,
  factionId = 'thanaric',
}: {
  structureId: StructureDef['id'];
  name: string;
  factionId?: FactionId;
}) {
  const [failed, setFailed] = useState(false);
  const src = `/assets/structures/${factionId}/${structureId}.jpg`;

  return (
    <div className="w-14 h-14 shrink-0 overflow-hidden border border-slate-700/80 bg-[#111d2a] relative">
      {!failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover block"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center text-[9px] font-mono-hud uppercase text-slate-400">
          {structureId.slice(0, 3)}
        </div>
      )}
    </div>
  );
}
