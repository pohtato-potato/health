// The matches that wait to be watched (football revamp part 1, section 1). Pure helpers over `save.waiting`; a save from
// before the list kept one match in `save.paused`, which reads as the first element.
import type { FbSave, PausedMatch } from './tables';

const order = (a: PausedMatch, b: PausedMatch) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.prep.slot ?? 0) - (b.prep.slot ?? 0) || (a.prep.leg ?? 0) - (b.prep.leg ?? 0));

/** The list, oldest first. A legacy `paused` becomes the first element. */
export function waitingOf(save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): PausedMatch[] {
  if (!save) return [];
  const list = save.waiting ?? [];
  return save.paused && !list.some((p) => p.id === save.paused!.id) ? [save.paused, ...list].sort(order) : list;
}
/** Kick-off pressed, or a call or half-time already made: the input is frozen and never refreshed again. */
export const isKickedOff = (p: Pick<PausedMatch, 'kicked' | 'picks' | 'halfSeen'>): boolean => Boolean(p.kicked || p.picks.length || p.halfSeen);
/** The oldest waiting match. */
export const headOf = (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): PausedMatch | undefined => waitingOf(save)[0];
/** The list with one more match, sorted by date, then kick-off slot. */
export const withAdded = (list: PausedMatch[], p: PausedMatch): PausedMatch[] => [...list.filter((x) => x.id !== p.id), p].sort(order);
export const without = (list: PausedMatch[], id: string): PausedMatch[] => list.filter((p) => p.id !== id);
/** A save with the list written as `waiting` and the legacy `paused` gone (an empty list removes both). */
export function withWaiting<T extends Pick<FbSave, 'waiting' | 'paused'>>(save: T, list: PausedMatch[]): T {
  const next = { ...save, waiting: list.length ? list : undefined };
  delete next.paused;
  if (!next.waiting) delete next.waiting;
  return next;
}

const COMP_WORD: Partial<Record<PausedMatch['prep']['comp'], string>> = { bigcup: 'The Big Cup', tiercup: 'The tier cup', continental: 'The Continental Cup', playoff: 'The play-offs', friendly: 'Friendly' };
/** What a waiting match is, when it is not a league match: its round (which names the cup) or its competition. League: undefined. */
export const cupLabel = (p: Pick<PausedMatch, 'prep'>): string | undefined => (p.prep.comp === 'league' ? undefined : p.prep.round ?? COMP_WORD[p.prep.comp] ?? 'Cup tie');
