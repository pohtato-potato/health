import type { DayKey } from '../domain/dates';

/** Stored on the save: the season it is for, the first logging day it plays, and the last if it was turned off. */
export interface LeaguePace { season: number; from: DayKey; to?: DayKey }

/**
 * The slot is the match's place in the day: 0 is the one a day at one a day would play, and keeps its old seed and
 * id; 1 and 2 are the extra matchdays and get their own, so the three are independent and replay the same.
 */
export const slotKey = (slot: number): string[] => (slot ? [`#${slot}`] : []);
export const matchIdFor = (date: DayKey, leg: number | undefined, slot: number) => `${date}:${leg ?? 1}${slot ? `#${slot}` : ''}`;

/** The league pace setting is retired, including on saves that still hold it. */
export function paceOn(_save: { pace?: LeaguePace; season: number; phase: string }, _date: DayKey): boolean {
  return false;
}
