import type { DayKey } from '../../../../domain/dates';
import type { FormTile, Record3, StintRow, TimelineItem } from '../../../../football/look/people';
import type { Person } from '../../../../football/world/types';

/** What a person's page needs, read once by `loadWorldPerson`. Everything here is safe to show: nothing unwatched is in it. */
export interface Tile { value: string; label: string }

export interface ClubBar extends StintRow {
  name: string;
}

export interface PastBar {
  /** A club we know by name: its colours and page. */
  id?: string;
  name: string;
  years?: string;
}

export interface ManagerView {
  /** Divisions 1 to 5 get the whole page; the rest the slab, the record and the clubs. */
  full: boolean;
  club?: { id: string; name: string };
  /** The club's place in its division. */
  place?: { n: number; of: number; division: string };
  record?: Record3 & { since: DayKey; /** Older results are no longer kept, so the count starts later. */ kept: boolean };
  timeline: TimelineItem[];
  quote?: { text: string; fromFill: boolean };
}

export interface PersonData {
  person: Person;
  /** Club names by id, for every club he has been at. */
  clubs: Map<string, string>;
  seasons: { id: number; goals?: number; rating?: number }[];
  today: DayKey;
  /** The club he is at now. */
  club?: { id: string; name: string };
  age: number;
  country: string;
  isManager: boolean;
  /** Shirt number, from the storymaster or worked out. Players only. */
  number?: number;
  tiles: Tile[];
  /** A line saying why a tile is blank. */
  wait?: string;
  form: FormTile[];
  stints: ClubBar[];
  past: PastBar[];
  manager?: ManagerView;
  /** Brabo's own player: the link to his page in the squad. */
  habitId?: string;
}
