import type { DayKey } from '../../domain/dates';

export type Position = 'GK' | 'DF' | 'MF' | 'FW';

export interface Person {
  id: string;
  kind: 'player' | 'youth' | 'manager' | 'free';
  clubId: string | null;
  name: string;
  born: string; // YYYY-MM-DD
  approxAge?: boolean;
  nation: string;
  position?: Position;
  rating: number;
  potential: number;
  form: number[]; // Last 5 marks, 1–10.
  season: { goals: number; yellows: number; reds: number; apps: number };
  total: { goals: number; apps: number };
  clubs: { clubId: string; from: string; to?: string }[];
  retired: number | null; // Season id.
  habitId?: string;
  invented?: boolean;
  banned?: number; // Matches left.
  onLoanAt?: string; // Brabo, while loaned in.
}

export interface WorldMatch {
  id: string;
  season: number;
  day: number;
  comp: string;
  home: string;
  away: string;
  score: [number, number];
  scorers: { personId: string; minute: number; own?: boolean }[];
  cards: { personId: string; minute: number; red: boolean }[];
}

export type StoryKind = string;
export type StoryFacts = Record<string, unknown>;

export interface Story {
  id: string;
  date: DayKey;
  kind: StoryKind;
  subjects: { clubs: string[]; people: string[]; habits: string[] };
  weight: number;
  facts: StoryFacts;
  spoils: string | null;
}
