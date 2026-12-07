// The Storymaster's state lives in FbSave.master. Nothing here touches a health table.
import type { DayKey } from '../../domain/dates';
import type { FillField, PackEvent } from './pack';

export interface BigMoment { kind: 'title' | 'promotion' | 'relegation' | 'sacking' | 'run' | 'slump' | 'final'; date: DayKey; text: string }

/** Words the Storymaster put on a page. Read only through fills.ts; never touches a result, squad, rating or odds. */
export interface Fill { field: FillField; subject: string; value: string; detail?: string; on: DayKey; chapter: number }

export interface MasterState {
  chapter: number;
  notebook: string;
  lore: { id: string; clubs: string[]; people: string[]; text: string; chapter?: number }[];
  queue: PackEvent[];
  wishlist: { want: string; why?: string; chapter: number }[];
  log: { chapter: number; eventId: string; on: DayKey; ok: boolean; why?: string }[];
  chapters: { chapter: number; importedOn: DayKey; title: string; opening: string; pages: { on: DayKey; title: string; text: string }[] }[];
  front: { on: DayKey; headline: string; text: string; clubs: string[]; chapter?: number }[];
  forms: { club: string; delta: number; until: DayKey; chapter?: number }[];
  rivalries: { a: string; b: string; why: string; since: DayKey; chapter?: number }[];
  storylines: { id: string; title: string; text: string; clubs: string[]; people: string[]; open: boolean; since: DayKey; last: DayKey; chapter?: number }[];
  /** Open fields, oldest first (at most 500). Absent from saves made before they existed. */
  fills?: Fill[];
  bigMoment?: BigMoment;
  /** What the last import replaced, so a narrow undo can put the notebook and wishlist back. */
  lastImport?: { chapter: number; on: DayKey; at: number; prevNotebook: string; prevWishlist: MasterState['wishlist'] };
}

export function emptyMaster(): MasterState {
  return { chapter: 0, notebook: '', lore: [], queue: [], wishlist: [], log: [], chapters: [], front: [], forms: [], rivalries: [], storylines: [] };
}
