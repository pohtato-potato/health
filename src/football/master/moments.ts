// Big moments: a night worth sending to the storymaster. Checked in order; the first wins.
import type { DayKey } from '../../domain/dates';
import { clubById } from '../data/load';
import type { World } from '../store/play';
import { OWN } from '../store/season';
import type { StoredMatch } from '../store/tables';
import type { BigMoment } from './state';

const IS_FINAL = /(^|, )Final$|Playoff final/;
const newest = (a: StoredMatch, b: StoredMatch) => a.date.localeCompare(b.date) || (a.leg ?? 0) - (b.leg ?? 0) || a.day - b.day;

/** Whether a streak of exactly `n` just reached tonight: the last `n` all `hit`, the one before not. */
function justReached(rows: StoredMatch[], date: DayKey, n: number, hit: (m: StoredMatch) => boolean): boolean {
  if (rows.length < n || rows.at(-1)!.date !== date) return false;
  if (!rows.slice(-n).every(hit)) return false;
  const before = rows.at(-n - 1);
  return !before || !hit(before);
}

/** Whether the streak of exactly `n` ends at row `i`: rows i-n+1..i all `hit`, the one before not. */
function streakEndsAt(rows: StoredMatch[], i: number, n: number, hit: (m: StoredMatch) => boolean): boolean {
  if (i < n - 1 || !rows.slice(i - n + 1, i + 1).every(hit)) return false;
  return i - n < 0 || !hit(rows[i - n]);
}

/**
 * A Brabo match that waited and has just been stored (watched, skipped or finished by the assistant): the final, the
 * unbeaten run and the losing run, keyed on that match. A run fires only for the match that completes it, so one run
 * never fires twice.
 */
export function bigMomentForMatch(w: World, m: StoredMatch): BigMoment | undefined {
  const mk = (kind: BigMoment['kind'], text: string): BigMoment => ({ kind, date: m.date, text });
  if (m.home !== OWN && m.away !== OWN) return undefined;
  if (IS_FINAL.test(m.round ?? '')) return mk('final', 'Brabo are in a final');
  const mine = [...w.past.filter((x) => x.id !== m.id), ...w.matches.filter((x) => x.id !== m.id), m].filter((x) => x.home === OWN || x.away === OWN).sort(newest);
  if (m.comp === 'league') {
    const league = mine.filter((x) => x.comp === 'league');
    if (streakEndsAt(league, league.indexOf(m), 10, (x) => x.result !== 'L')) return mk('run', 'Brabo are unbeaten in 10');
  }
  if (streakEndsAt(mine, mine.indexOf(m), 5, (x) => x.result === 'L')) return mk('slump', 'Brabo have lost 5 in a row');
  return undefined;
}

export function bigMomentOn(w: World, date: DayKey): BigMoment | undefined {
  const mk = (kind: BigMoment['kind'], text: string): BigMoment => ({ kind, date, text });
  const s = w.season;
  if (s.endedOn === date && s.final) {
    const tier = s.tierOf[OWN];
    const table = s.final.tables[tier as keyof typeof s.final.tables] ?? [];
    if (table[0]?.id === OWN) return mk('title', 'Brabo are champions');
    if (s.final.up[tier as keyof typeof s.final.up]?.includes(OWN) || s.final.level?.dir === 'up') return mk('promotion', 'Brabo are promoted');
    if (s.final.down[tier as keyof typeof s.final.down]?.includes(OWN) || s.final.level?.dir === 'down') return mk('relegation', 'Brabo are relegated');
  }
  const mine = [...w.past, ...w.matches].filter((m) => m.home === OWN || m.away === OWN).sort(newest);
  if (mine.some((m) => m.date === date && IS_FINAL.test(m.round ?? ''))) return mk('final', 'Brabo are in a final');
  const league = mine.filter((m) => m.comp === 'league');
  if (justReached(league, date, 10, (m) => m.result !== 'L')) return mk('run', 'Brabo are unbeaten in 10');
  if (justReached(mine, date, 5, (m) => m.result === 'L')) return mk('slump', 'Brabo have lost 5 in a row');
  const sacked = w.stories.find((x) => x.date === date && x.facts.kind === 'sacking' && (s.tierOf[x.facts.clubId] ?? 99) <= 5);
  if (sacked && sacked.facts.kind === 'sacking') {
    let name: string = sacked.facts.clubId;
    try { name = clubById(name).name; } catch { /* keep the id */ }
    return mk('sacking', `A sacking at ${name}`);
  }
  return undefined;
}
