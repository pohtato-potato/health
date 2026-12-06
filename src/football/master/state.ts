// The Storymaster's state lives in FbSave.master. Nothing here touches a health table.
import type { DayKey } from '../../domain/dates';
import type { PackEvent } from './pack';

export interface BigMoment { kind: 'title' | 'promotion' | 'relegation' | 'sacking' | 'run' | 'slump' | 'final'; date: DayKey; text: string }

export interface MasterState {
  chapter: number;
  notebook: string;
  lore: { id: string; clubs: string[]; people: string[]; text: string }[];
  queue: PackEvent[];
  wishlist: { want: string; why?: string; chapter: number }[];
  log: { chapter: number; eventId: string; on: DayKey; ok: boolean; why?: string }[];
  chapters: { chapter: number; importedOn: DayKey; title: string; opening: string; pages: { on: DayKey; title: string; text: string }[] }[];
  front: { on: DayKey; headline: string; text: string; clubs: string[] }[];
  forms: { club: string; delta: number; until: DayKey }[];
  rivalries: { a: string; b: string; why: string; since: DayKey }[];
  storylines: { id: string; title: string; text: string; clubs: string[]; people: string[]; open: boolean; since: DayKey; last: DayKey }[];
  bigMoment?: BigMoment;
  lastImport?: { chapter: number; on: DayKey; snapshotId: string };
}

/** The one pre-import copy of every fb* table (and the save), kept for the undo. Never in a backup. */
export interface FbSnapshot {
  id: string;
  takenOn: DayKey;
  chapter: number;
  tables: Record<string, unknown[]>;
}

export function emptyMaster(): MasterState {
  return { chapter: 0, notebook: '', lore: [], queue: [], wishlist: [], log: [], chapters: [], front: [], forms: [], rivalries: [], storylines: [] };
}
