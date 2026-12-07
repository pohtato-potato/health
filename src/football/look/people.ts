import { daysBetween } from '../../domain/dates';
import { storyFact } from '../world/storyteller';
import type { Person, Story, WorldMatch } from '../world/types';
import { markBand, type Band } from './colours';

/** Pure helpers for a player's or a manager's page (board 12). Nothing here reads the database. */

const HOME_NATIONS: Record<string, string> = { EN: 'England', SC: 'Scotland', WA: 'Wales', NI: 'Northern Ireland' };
const regions = (() => { try { return new Intl.DisplayNames('en', { type: 'region', fallback: 'code' }); } catch { return undefined; } })();

/** A country's name from its code. The home nations have codes of their own; an unknown code comes back as it was. */
export function countryName(code: string): string {
  const c = code.trim().toUpperCase();
  if (!c) return '';
  if (HOME_NATIONS[c]) return HOME_NATIONS[c];
  try { return regions?.of(c) ?? c; } catch { return c; }
}

const PARTICLES = new Set(['van', 'von', 'de', 'da', 'di', 'del', 'der', 'den', 'dos', 'du', 'le', 'la', 'el', 'al', 'ten', 'ter']);

/** A name as first names and surname; a lower-case particle goes with the surname ("van der Vaart"). */
export function splitName(name: string): { first?: string; last: string } {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { last: words[0] ?? '' };
  let i = words.length - 1;
  while (i > 1 && PARTICLES.has(words[i - 1])) i--;
  if (i === 1 && PARTICLES.has(words[0])) return { last: words.join(' ') };
  return { first: words.slice(0, i).join(' '), last: words.slice(i).join(' ') };
}

/**
 * How far to step the slab's surname down so that it fits at 340 px: the longest piece that cannot break (a word, or
 * a hyphenated half) decides. 1 is the full size.
 */
export function nameFit(last: string): 1 | 2 | 3 | 4 {
  const longest = Math.max(0, ...last.split(/[\s-]+/).map((w) => [...w].length));
  return longest <= 8 ? 1 : longest <= 10 ? 2 : longest <= 13 ? 3 : 4;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "6 Dec"; the year follows when it is not `thisYear`. */
export function fmtDM(key: string, thisYear?: number): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return key;
  return `${d} ${MONTHS[m - 1]}${thisYear !== undefined && y !== thisYear ? ` ${y}` : ''}`;
}

export interface FormTile { mark: number; text: string; band: Band }
/** The last five match marks, each with its band. Fewer is fine; none is an empty list. */
export function formTiles(form: number[]): FormTile[] {
  return form.slice(-5).map((mark) => ({ mark, text: mark.toFixed(1), band: markBand(mark) }));
}

export interface StintRow { clubId: string; from: string; to?: string; seeded: boolean; label: string; days: number; share: number }

/**
 * A person's clubs, newest first, with real dates. A first stint that began when the world did (on `seed.on`) did not
 * begin then: it reads "from before <the snapshot date>", or "until <date>" once it has ended. `share` is its length
 * as a part of the longest stay (0 to 1), for the width of its bar.
 */
export function stintsOf(clubs: Person['clubs'], seed: { on: string; date: string } | undefined, today: string): StintRow[] {
  const year = Number(today.slice(0, 4));
  const rows = clubs.map((c, i): Omit<StintRow, 'share'> => {
    const seeded = i === 0 && !!seed && c.from <= seed.on;
    const label = seeded
      ? (c.to ? `until ${fmtDM(c.to, year)}` : `from before ${fmtDM(seed.date, year)}`)
      : (c.to ? `${fmtDM(c.from, year)} to ${fmtDM(c.to, year)}` : `from ${fmtDM(c.from, year)}`);
    const start = seeded ? seed.date : c.from;
    return { clubId: c.clubId, from: c.from, to: c.to, seeded, label, days: Math.max(1, daysBetween(start, c.to ?? today)) };
  });
  const longest = Math.max(1, ...rows.map((r) => r.days));
  return rows.map((r) => ({ ...r, share: r.days / longest })).reverse();
}

/** A world match's id holds the day it was played: `season:YYYY-MM-DD:comp:home:away:slot`. */
export function worldMatchDate(id: string): string | undefined {
  return id.match(/^\d+:(\d{4}-\d{2}-\d{2}):/)?.[1];
}

export interface Record3 { w: number; d: number; l: number }

/**
 * A club's league wins, draws and losses from `since` on, from the world's dated results and Brabo's own matches
 * against it. `seen` says which of Brabo's matches the owner has watched: an unwatched one is never counted.
 */
export function recordSince(a: {
  clubId: string; since: string;
  world: Pick<WorldMatch, 'id' | 'home' | 'away' | 'score' | 'comp'>[];
  own: { id: string; date: string; comp: string; opp: string; result: 'W' | 'D' | 'L' }[];
  seen: (id: string) => boolean;
}): Record3 {
  const r = { w: 0, d: 0, l: 0 };
  for (const m of a.world) {
    if (m.comp !== 'league' || (m.home !== a.clubId && m.away !== a.clubId)) continue;
    const date = worldMatchDate(m.id);
    if (!date || date < a.since) continue;
    const [mine, theirs] = m.home === a.clubId ? m.score : [m.score[1], m.score[0]];
    if (mine > theirs) r.w++; else if (mine < theirs) r.l++; else r.d++;
  }
  for (const m of a.own) {
    if (m.comp !== 'league' || m.opp !== a.clubId || m.date < a.since || !a.seen(m.id)) continue;
    if (m.result === 'L') r.w++; else if (m.result === 'W') r.l++; else r.d++;
  }
  return r;
}

export type TimelineKind = 'gold' | 'win' | 'event';
export interface TimelineItem { id: string; date: string; kind: TimelineKind; text: string }
export const TIMELINE_MAX = 8;

/**
 * What the world recorded around a manager, inside his stints: stories naming him, or naming a club he was at while
 * he was there. The heaviest eight, newest first. Awards are gold, wins and giant-killings by his club green, the rest
 * blue. Pass only stories that are safe to show (`visibleStories`).
 */
export function timelineOf(
  stories: Story[], manager: { id: string; clubs: Person['clubs'] }, name: (id: string) => string, limit = TIMELINE_MAX,
): TimelineItem[] {
  const stintAt = (date: string) => manager.clubs.find((c) => date >= c.from && (!c.to || date <= c.to));
  const mine = stories.filter((s) => {
    const stint = stintAt(s.date);
    if (!stint) return false;
    return s.subjects.people.includes(manager.id) || s.subjects.clubs.includes(stint.clubId);
  });
  const kindOf = (s: Story): TimelineKind => {
    const club = stintAt(s.date)?.clubId;
    const f = s.facts;
    if (f.kind === 'award') return 'gold';
    if (f.kind === 'giant') return f.winner === club ? 'win' : 'event';
    if (f.kind === 'result') {
      const [h, a] = f.score;
      return (f.home === club && h > a) || (f.away === club && a > h) ? 'win' : 'event';
    }
    return 'event';
  };
  return mine
    .sort((a, b) => b.weight - a.weight || b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
    .slice(0, limit)
    .sort((a, b) => b.date.localeCompare(a.date) || b.weight - a.weight || a.id.localeCompare(b.id))
    .map((s) => ({ id: s.id, date: s.date, kind: kindOf(s), text: storyFact(s.facts, name) }));
}
