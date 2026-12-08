// The Storymaster's open fields: words on a page, nothing else. Pages read them only through these two functions.
// A fill never reaches people, matches, ratings, odds or talks; it lives in FbSave.master.fills.
import type { FbSave } from '../store/tables';
import type { FillField } from './pack';
import type { Fill } from './state';

/** At most this many fills are kept; the oldest go first. */
export const MAX_FILLS = 500;
/** A person's earlier clubs ("past") are kept to this many. */
export const MAX_PAST = 20;

type Readable = Pick<FbSave, 'master' | 'lastPlayed'>;

/** The fills that have happened: nothing dated after the last day played, oldest first. Old saves have none. */
const played = (save: Readable): Fill[] => {
  const last = save.lastPlayed;
  const all: unknown = save.master?.fills;
  if (!last || !Array.isArray(all)) return [];
  return all.filter((f): f is Fill => !!f && typeof f === 'object' && typeof f.field === 'string' && typeof f.subject === 'string' && typeof f.value === 'string' && typeof f.on === 'string' && f.on <= last);
};

/** The newest fill for this field and subject (for `award`, the whole subject string), or undefined. */
export function fillFor(save: Readable, field: FillField, subject: string): Fill | undefined {
  const all = played(save).filter((f) => f.field === field && f.subject === subject);
  return all.reduce<Fill | undefined>((best, f) => (!best || f.on >= best.on ? f : best), undefined);
}

/** Every fill for the field (and subject, when given), oldest first. */
export function fillsFor(save: Readable, field: FillField, subject?: string): Fill[] {
  return played(save).filter((f) => f.field === field && (subject === undefined || f.subject === subject));
}

/** Adds a fill to a list: the newer replaces the same field and subject, except `past`, which appends. Returns a new list. */
export function addFill(list: readonly Fill[], fill: Fill): Fill[] {
  let next = fill.field === 'past' ? [...list] : list.filter((f) => !(f.field === fill.field && f.subject === fill.subject));
  next.push(fill);
  if (fill.field === 'past') {
    const mine = next.filter((f) => f.field === 'past' && f.subject === fill.subject);
    if (mine.length > MAX_PAST) { const drop = new Set(mine.slice(0, mine.length - MAX_PAST)); next = next.filter((f) => !drop.has(f)); }
  }
  return next.length > MAX_FILLS ? next.slice(-MAX_FILLS) : next;
}
