import type { DayKey } from '../../domain/dates';
import type { Storyline } from '../story4/types';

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
  standInKeeper?: true; // Only on a match XI copy.
  rating: number;
  potential: number;
  form: number[]; // Last 5 marks, 1–10.
  season: { goals: number; yellows: number; reds: number; apps: number; marks?: number };
  total: { goals: number; apps: number };
  clubs: { clubId: string; from: string; to?: string }[];
  retired: number | null; // Season id.
  habitId?: string;
  former?: true;
  invented?: boolean;
  known?: boolean;
  banned?: number; // Matches left.
  onLoanAt?: string; // Brabo, while loaned in.
  managerRisk?: { season: number; matchday: number; days: number };
  sackedSeason?: number;
  sackingSpoils?: string;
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

interface TransferFacts {
  personId: string;
  from: string | null;
  to: string;
  deadline: boolean;
  size: 'big' | 'small';
  fee?: number;
}

export type StoryFacts =
  | { kind: 'result'; matchId: string; home: string; away: string; score: [number, number]; upset: boolean }
  | { kind: 'goals'; personId: string; clubId: string; matchId: string; count: number; milestone?: number }
  | ({ kind: 'transfer' } & TransferFacts)
  | ({ kind: 'deadline'; deadline: true } & TransferFacts)
  | { kind: 'sacking'; managerId: string; clubId: string; reason?: string }
  | { kind: 'hiring'; managerId: string; clubId: string; reason?: string }
  | { kind: 'retirement'; personId: string; age: number; goals: number; apps: number; star: boolean }
  | { kind: 'debut'; personId: string; clubId: string; age: number }
  | { kind: 'loan-in'; personId: string; from: string; unit: string; menteeHabit: string; days: number }
  | { kind: 'breakthrough'; habitId: string; mentorId: string; gain: '+1' | 'trait' }
  | { kind: 'loan-out'; habitId: string; clubId: string; apps: number; goals: number; brought?: string }
  | { kind: 'signed'; personId: string; habitId: string; fee: number }
  | { kind: 're-tied'; personId: string; habitId: string; from?: string }
  | { kind: 'facing'; personId: string; habitId: string; clubId: string; matchDate: DayKey }
  | { kind: 'mentor'; mentorId: string; habitId: string; day: number; done: boolean }
  | { kind: 'award'; award: 'player' | 'boot' | 'young' | 'manager'; place: number; id: string; habit: boolean; season: number; period?: 'month' }
  | { kind: 'milestone'; personId: string; what: 'hundred' | 'hat-trick' | 'big-move' | 'tenth-season'; clubId: string; from?: string }
  | { kind: 'giant'; matchId: string; winner: string; loser: string; gap: number; score: [number, number] }
  | { kind: 'nemesis'; who: string; as: 'person' | 'club' | 'manager' }
  | { kind: 'watching'; habitId: string; clubId: string }
  | { kind: 'storyline'; habitId: string; line: Storyline['kind']; beat: string; n?: number }
  | { kind: 'captain'; habitId: string; unit: string; from?: string }
  | { kind: 'legend'; subject: string; real: boolean; why: string }
  | { kind: 'era'; era: 'habit' | 'club'; name: string; from: DayKey; to: DayKey }
  | { kind: 'old-self'; month: string }
  | { kind: 'master'; headline: string; text: string; lead?: boolean };

export type StoryKind = StoryFacts['kind'];

export interface Story {
  id: string;
  date: DayKey;
  kind: StoryKind;
  subjects: { clubs: string[]; people: string[]; habits: string[] };
  weight: number;
  facts: StoryFacts;
  spoils: string | null;
}
