import type { DayKey } from '../../domain/dates';
import type { Unit } from '../content/types';

export type Speaker = {
  role: 'habit' | 'real' | 'signing' | 'staff' | 'mentor' | 'former' | 'captain';
  name: string;
  ref?: string;
  club?: string;
};

export interface ChatLine {
  id: string;
  date: DayKey;
  season: number;
  speaker: Speaker;
  text: string;
  lineId: string;
  spoils: string | null;
  thread: string;
}

export interface Storyline {
  id: string;
  habitId: string;
  kind: 'streak' | 'slump' | 'best' | 'pushing' | 'arrival';
  from: DayKey;
  last: DayKey;
  beats: string[];
  open: boolean;
  heat: number;
}

export interface Part4State {
  lines: Storyline[];
  four?: string[];
  captain?: { id: string; unit: Unit; since: DayKey; season: number };
  leaders?: Partial<Record<Unit, string>>;
  honours: { id: string; name: string; real: boolean; on: DayKey; why: string }[];
  eras: Era[];
  unitWeeks: { week: DayKey; means: Partial<Record<Unit, number>> }[];
  near: string[];
  sessions?: Record<string, number>;
  founded: string[];
  chatted: string[];
}

export interface Era {
  id: string;
  kind: 'habit' | 'club';
  name: string;
  from: DayKey;
  to: DayKey;
  best: string[];
}

export interface Beat {
  habitId: string;
  line: Storyline['kind'];
  beat: 'open' | 'milestone' | 'ended' | 'back' | 'closing' | 'took' | 'settled';
  n?: number;
  weight: number;
}

export function emptyPart4(): Part4State {
  return { lines: [], honours: [], eras: [], unitWeeks: [], near: [], founded: [], chatted: [] };
}
