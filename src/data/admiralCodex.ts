import { ADMIRALS } from '../engine/admirals';

export interface AdmiralCodexEntry {
  codexEntry: string;
  history: string;
  biography: string;
}

export const ADMIRAL_CODEX: Record<string, AdmiralCodexEntry> = Object.fromEntries(
  ADMIRALS.map((adm) => [
    adm.id,
    {
      codexEntry: '',
      history: '',
      biography: '',
    },
  ]),
);

export function getAdmiralCodexEntry(admiralId: string): AdmiralCodexEntry {
  return (
    ADMIRAL_CODEX[admiralId] ?? {
      codexEntry: '',
      history: '',
      biography: '',
    }
  );
}
