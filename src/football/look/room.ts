import type { DayKey } from '../../domain/dates';
import type { ChatLine, Speaker } from '../story4/types';
import { shirtNumbers } from './numbers';

/** The dressing room (board 12): who wears what colour and number, which lines are on the stage, which have come in. */

/** One colour a speaker, from a fixed eight; every one reads at 4.5:1 on the plate. */
export const SPEAKER_COLOURS = ['#7fb8ef', '#6fd7a3', '#ff9a6b', '#f08cc0', '#b89cff', '#f2c46d', '#8fdcb6', '#e79a9a'] as const;
/** The plate is 90% dark: this is the lightest it can come out over the lightest pixel of the painting. */
export const PLATE_WORST = '#262a30';
/** The newest day's lines on the stage: no more than this. */
export const STAGE_MAX = 6;

/** The key a speaker is known by: his ref when he has one, else his name. */
export const speakerKey = (s: Speaker): string => s.ref ?? s.name;

/** FNV-1a: the same number for the same text on every device. */
function hashOf(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

/**
 * A colour for each speaker on screen, from a stable hash of his key. Two speakers never share one while colours
 * remain: the later key (in sorted order, so the input order changes nothing) takes the next free colour.
 */
export function speakerColours(speakers: Speaker[]): Map<string, string> {
  const keys = [...new Set(speakers.map(speakerKey))].sort();
  const out = new Map<string, string>();
  const used = new Set<number>();
  for (const key of keys) {
    let at = hashOf(key) % SPEAKER_COLOURS.length;
    if (used.size < SPEAKER_COLOURS.length) while (used.has(at)) at = (at + 1) % SPEAKER_COLOURS.length;
    used.add(at);
    out.set(key, SPEAKER_COLOURS[at]);
  }
  return out;
}

/** The stage: the latest lines (six at most) of the newest day, in order. Everything else stays below, as before. */
export function roomSplit(lines: ChatLine[]): { date?: DayKey; stage: ChatLine[]; below: ChatLine[] } {
  const date = lines.reduce<DayKey | undefined>((best, l) => (best === undefined || l.date > best ? l.date : best), undefined);
  if (date === undefined) return { date, stage: [], below: [] };
  const today = lines.filter((l) => l.date === date);
  const stage = today.slice(-STAGE_MAX);
  const on = new Set(stage.map((l) => l.id));
  return { date, stage, below: lines.filter((l) => !on.has(l.id)) };
}

/**
 * The habit roster: every habit player is known (so his name links), but only the squad wears a number. Numbers go 2 up in a
 * fixed order from the ids alone (a habit has no position, so no keeper); a reserve, an academy player or one who left has none.
 */
export function habitNumbers(players: { id: string; status: string }[]): Map<string, number | undefined> {
  const numbers = shirtNumbers(players.filter((p) => p.status === 'squad').map((p) => ({ id: p.id, position: undefined })));
  return new Map(players.map((p) => [p.id, numbers.get(p.id)]));
}

const WEARS_NUMBER: Speaker['role'][] = ['habit', 'captain', 'signing', 'real'];
/** Staff have no shirt: the Brabo crest. Everyone else a shirt, numbered only when he is on the habit roster. */
export function shirtFor(s: Speaker, numbers: ReadonlyMap<string, number | undefined>): { kind: 'crest' } | { kind: 'shirt'; num: number | undefined } {
  if (s.role === 'staff') return { kind: 'crest' };
  return { kind: 'shirt', num: WEARS_NUMBER.includes(s.role) && s.ref !== undefined ? numbers.get(s.ref) : undefined };
}

const KEY = 'b12-room-arrived';
const KEEP = 60;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const defaultStore = (): Store | undefined => { try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; } };

/** The lines that have already come in once. A broken or missing store means none: they come in, which is harmless. */
export function arrivedIds(store: Store | undefined = defaultStore()): Set<string> {
  try {
    const raw = store?.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch { return new Set(); }
}

export function markArrived(ids: string[], store: Store | undefined = defaultStore()): void {
  try {
    if (!store) return;
    const next = [...new Set([...arrivedIds(store), ...ids])].slice(-KEEP);
    store.setItem(KEY, JSON.stringify(next));
  } catch { /* nothing to remember it in */ }
}
