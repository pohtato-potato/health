import type { DayKey } from '../../domain/dates';
import { fmtDayMonth } from '../../domain/format';
import { clubById } from '../data/load';
import { clockSize, scopeOf, type Fact } from '../fog/fog';
import { fillFor } from '../master/fills';
import { targetName, type Scout, type ScoutWorld } from '../scouts/scouts';
import type { FbSave } from '../store/tables';
import type { Person } from '../world/types';

/** The scouts page (board 12): tickets and the desk. Read-only; every choice about what shows is made here, not in the markup. */

type Fills = Pick<FbSave, 'master' | 'lastPlayed'>;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export interface Ticket {
  id: Scout['id'];
  /** The scout's name. */
  who: string;
  /** What is watched, in words. */
  name: string;
  /** The watched club's crest; none for a division or abroad. */
  crest?: string;
  /** The club whose colours the ticket wears: the watched club, or Brabo for a division or abroad. */
  kit: string;
  short?: string;
  from: 'Antwerp';
  to: string;
  filled: number;
  size: number;
  back?: string;
}

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Back on 12 Dec" while the storymaster's date for this scout is still ahead; nothing before it is played or once it has come. */
export function tripBack(save: Fills | undefined, scout: Scout['id'], today: DayKey): string | undefined {
  const value = save ? fillFor(save, 'trip', scout)?.value : undefined;
  return value && DAY.test(value) && value > today ? `Back on ${fmtDayMonth(value)}` : undefined;
}

export function ticketOf(scout: Scout, world: ScoutWorld, save: Fills | undefined, today: DayKey): Ticket {
  const scope = scopeOf(scout.target);
  const name = upper(targetName(world, scout.target));
  const base = { id: scout.id, who: scout.name, name, from: 'Antwerp' as const, filled: scout.filled, size: clockSize(scout.target), back: tripBack(save, scout.id, today) };
  if (scope.kind !== 'club') return { ...base, kit: 'brabo', to: name };
  let city = '', short: string | undefined;
  try { const c = clubById(scope.id); city = c.city; short = c.short; } catch { /* a club the world no longer has */ }
  return { ...base, crest: scope.id, kit: scope.id, short, to: city || name };
}

export interface DeskPerson {
  id: string;
  name: string;
  position?: string;
  clubId: string | null;
  clubName?: string;
  /** Only when the club's rating has been scouted. */
  rating?: number;
  /** 1 to 5, only from a storymaster fill. */
  stars?: number;
  /** Only when his club's page already shows him openly. */
  link: boolean;
}

export interface DeskCard {
  key: string;
  day: DayKey;
  where: string;
  /** The watched club's crest, for a trip with no people to show. */
  crest?: string;
  kit: string;
  /** At most `PEOPLE_SHOWN` of them. */
  people: DeskPerson[];
  /** How many more the find named, not shown. */
  more: number;
  facts: string;
}

const FACT_WORDS: Record<Fact, string> = {
  kit: 'their kit', rating: 'their rating', style: 'how they play', weak: 'their weak side', known: 'a known ability',
  hidden: 'a hidden ability', manager: 'their manager', history: 'their history',
};
const ORDER: Fact[] = ['kit', 'rating', 'style', 'weak', 'known', 'hidden', 'manager', 'history'];
const join = (w: string[]) => (w.length <= 1 ? w.join('') : `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}`);
const factWords = (facts: Iterable<Fact>) => join(ORDER.filter((f) => new Set(facts).has(f)).map((f) => FACT_WORDS[f]));

/** How many newest finds the desk keeps. */
export const DESK_MAX = 6;
/** A find can list a whole eleven: the desk shows this many people of it, and counts the rest. */
export const PEOPLE_SHOWN = 3;

const nameOf = (id: string) => { try { return clubById(id).name; } catch { return undefined; } };

export interface DeskInput {
  save: Pick<FbSave, 'scoutLog' | 'master' | 'lastPlayed'>;
  person: (id: string) => Person | undefined;
  /** Does his club's page show him in its eleven? */
  inXi: (personId: string, clubId: string) => boolean;
  /** What is known of a club now. */
  clubFacts: (clubId: string) => Set<Fact>;
}

/** The newest six scout reports that found people or facts, newest first, as cards. Nothing found: no cards. */
export function deskFinds(input: DeskInput): DeskCard[] {
  const log = (input.save.scoutLog ?? []).map((r, i) => ({ ...r, i }));
  log.sort((a, b) => b.day.localeCompare(a.day) || b.i - a.i);
  const cards: DeskCard[] = [];
  for (const { day, e, i } of log) {
    const people: DeskPerson[] = (e.people ?? []).flatMap((id) => {
      const p = input.person(id);
      if (!p) return [];
      const stars = Number(fillFor(input.save, 'stars', p.name)?.value);
      return [{
        id: p.id, name: p.name, position: p.position, clubId: p.clubId, clubName: p.clubId ? nameOf(p.clubId) : undefined,
        rating: p.clubId && input.clubFacts(p.clubId).has('rating') ? p.rating : undefined,
        stars: Number.isInteger(stars) && stars >= 1 && stars <= 5 ? stars : undefined,
        link: !!p.clubId && input.inXi(p.id, p.clubId),
      }];
    });
    // Best rated first, but only those whose rating may show; everyone else stays in the order listed (a stable sort).
    const ranked = people.map((p, n) => ({ p, n })).sort((a, b) => (b.p.rating ?? -1) - (a.p.rating ?? -1) || a.n - b.n).map((x) => x.p);
    const revealed = Object.entries(e.reveal).filter(([, f]) => f.length > 0);
    if (!people.length && !revealed.length) continue;
    const scope = scopeOf(e.target);
    const club = scope.kind === 'club' ? scope.id : undefined;
    const facts = !revealed.length ? '' : club
      ? `Learned ${factWords(revealed.flatMap(([, f]) => f))}.`
      : `${revealed.length} ${revealed.length === 1 ? 'club' : 'clubs'} gave up ${factWords(revealed.flatMap(([, f]) => f))}.`;
    cards.push({ key: `${day}:${e.target}:${i}`, day, where: scope.kind === 'club' ? (nameOf(scope.id) ?? 'a club') : scope.kind === 'div' ? `Division ${scope.tier}` : 'The clubs abroad', crest: club, kit: club ?? 'brabo', people: ranked.slice(0, PEOPLE_SHOWN), more: Math.max(0, ranked.length - PEOPLE_SHOWN), facts });
    if (cards.length === DESK_MAX) break;
  }
  return cards;
}
