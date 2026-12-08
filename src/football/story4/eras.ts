import { addDays, type DayKey } from '../../domain/dates';
import type { Unit } from '../content/types';
import type { Bracket } from '../pyramid/cups';
import { landsIn2 } from '../pyramid/movement';
import { OWN } from '../store/season';
import type { FbSeason, StoredMatch } from '../store/tables';
import { AXES, type Comp, type Tier } from '../types';
import { meetingOrder } from './memory';
import type { Era } from './types';

export interface HabitWeek {
  week: DayKey;
  active: Set<string>;
  means?: Partial<Record<Unit, number>>;
}

const STABLE_WEEKS = 4;
const WEEK_DAYS = 7;
const UNIT_MOVE = 8;

type Boundary = { index: number; label?: string };

export function habitEras(weeks: HabitWeek[], names: (id: string) => string): Era[] {
  const boundaries = new Map<number, Boundary>();
  for (let i = STABLE_WEEKS; i <= weeks.length - STABLE_WEEKS; i++) {
    const before = weeks.slice(i - STABLE_WEEKS, i);
    const after = weeks.slice(i, i + STABLE_WEEKS);
    if (addDays(before[0].week, (2 * STABLE_WEEKS - 1) * WEEK_DAYS) !== after.at(-1)!.week) continue;
    const starts = [...after[0].active].sort().find((id) =>
      before.every((w) => !w.active.has(id)) && after.every((w) => w.active.has(id)));
    const drops = [...before[0].active].some((id) =>
      before.every((w) => w.active.has(id)) && after.every((w) => !w.active.has(id)));
    if (starts !== undefined) boundaries.set(i, { index: i, label: names(starts) });
    else if (drops) boundaries.set(i, { index: i });
  }

  const byWeek = new Map(weeks.map((w) => [w.week, w]));
  for (const unit of AXES) {
    let lastBoundary: DayKey | undefined;
    let previousWeek: DayKey | undefined;
    let previousMove = 0;
    for (const [i, { week, means }] of weeks.entries()) {
      const now = means?.[unit];
      const then = byWeek.get(addDays(week, -STABLE_WEEKS * WEEK_DAYS))?.means?.[unit];
      const delta = now !== undefined && then !== undefined ? now - then : 0;
      const move = Math.abs(delta) >= UNIT_MOVE ? Math.sign(delta) : 0;
      if (move && (move !== previousMove || addDays(week, -WEEK_DAYS) !== previousWeek)
          && (lastBoundary === undefined || week >= addDays(lastBoundary, STABLE_WEEKS * WEEK_DAYS))) {
        lastBoundary = week;
        // A start names a shared boundary first, then a unit move, then a drop.
        if (boundaries.get(i)?.label === undefined) boundaries.set(i, { index: i, label: unit });
      }
      previousMove = move;
      previousWeek = week;
    }
  }

  const ordered = [...boundaries.values()].sort((a, b) => a.index - b.index);
  const eras: Era[] = [];
  let mergedFrom: number | undefined;
  for (let i = 1; i < ordered.length; i++) {
    const start = ordered[i - 1];
    const end = ordered[i].index;
    mergedFrom ??= start.index;
    if (weeks[end].week < addDays(weeks[start.index].week, STABLE_WEEKS * WEEK_DAYS)) continue;

    const counts = new Map<string, number>();
    for (const { active } of weeks.slice(mergedFrom, end)) {
      for (const id of active) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const best = [...counts].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).slice(0, 3).map(([id]) => id);
    const label = start.label ?? (best.length ? names(best[0]) : 'quiet');
    const from = weeks[mergedFrom].week;
    eras.push({ id: `habit:${from}`, kind: 'habit', name: `The ${label} era`, from, to: addDays(weeks[end].week, -1), best });
    mergedFrom = undefined;
  }
  return eras;
}

function clubEra(kind: string, name: string, from: DayKey, to: DayKey): Era {
  return { id: `club:${kind}:${from}`, kind: 'club', name, from, to, best: [] };
}

function promotedTo(final: FbSeason['final'], tier: Tier): number | undefined {
  if (!final || tier === undefined) return undefined;
  const to = final.double?.id === OWN && final.level?.id !== OWN ? tier - 2 : landsIn2(final, OWN, tier);
  return to < tier ? to : undefined;
}

function cupEra(cup: Bracket | undefined, comp: Comp, season: FbSeason, matches: StoredMatch[]): Era | undefined {
  if (cup?.winner !== OWN) return undefined;
  const round = cup.rounds.at(-1);
  const tie = round?.ties.find((t) => t.home === OWN || t.away === OWN);
  if (!round || !tie) return undefined;
  const opponent = tie.home === OWN ? tie.away : tie.home;
  const final = matches.find((m) => m.comp === comp && m.opp === opponent && m.result === 'W' && m.watched === true
    && (m.round === `${cup.name}, ${round.name}` || m.round === round.name));
  if (!final) return undefined;
  const name = cup.name.startsWith('The ') ? cup.name : `The ${cup.name}`;
  return clubEra(cup.id, `${name} run`, season.start, final.date);
}

/** The club's eras, and each single promotion (the honours board lists those; an era needs two in a row). One walk, one set of rules. */
export function clubRecord(seasons: FbSeason[], matches: StoredMatch[]): { eras: Era[]; promotions: Era[] } {
  const eras: Era[] = [];
  const promotions: Era[] = [];
  const brabo = matches.filter((m) => m.home === OWN || m.away === OWN).sort(meetingOrder);
  const bySeason = new Map<number, StoredMatch[]>();
  let run: StoredMatch[] = [];
  for (const match of brabo) {
    const played = bySeason.get(match.season) ?? [];
    played.push(match);
    bySeason.set(match.season, played);

    if (match.watched !== true) {
      // An unseen match is a gap in the record regardless of its result.
      run = [];
    } else if (match.result === 'L') {
      if (run.length >= 10) eras.push(clubEra('unbeaten', `The ${run.length}-match unbeaten run`, run[0].date, run.at(-1)!.date));
      run = [];
    } else run.push(match);
  }

  let rise: { count: number; from: FbSeason; last: number; to: number; end: DayKey } | undefined;
  const closeRise = () => {
    if (rise && rise.count >= 2) {
      eras.push(clubEra('rise', `The rise: Div ${rise.from.tierOf[OWN]} to Div ${rise.to}`, rise.from.start, rise.end));
    }
    rise = undefined;
  };

  for (const season of [...seasons].sort((a, b) => a.id - b.id)) {
    const { id, final, tierOf, start, dates } = season;
    const tier = tierOf[OWN];
    const played = bySeason.get(id) ?? [];
    const end = Object.values(dates).sort().at(-1) ?? start;
    const leagueSeen = !played.some((m) => m.comp === 'league' && m.watched !== true);
    if (leagueSeen && final?.tables[tier]?.[0]?.id === OWN) {
      eras.push(clubEra('title', `The Div ${tier} title era`, start, end));
    }

    const promotionSeen = leagueSeen && !played.some((m) => m.comp === 'playoff' && m.watched !== true);
    const to = promotionSeen ? promotedTo(final, tier) : undefined;
    if (to !== undefined) promotions.push(clubEra('promotion', `Promoted to Div ${to}`, start, end));
    if (to === undefined || (rise && (id !== rise.last + 1 || tier !== rise.to))) closeRise();
    if (to !== undefined) rise = { count: (rise?.count ?? 0) + 1, from: rise?.from ?? season, last: id, to, end };

    const cups = [
      cupEra(season.bigcup, 'bigcup', season, played),
      ...Object.values(season.tiercups).map((cup) => cupEra(cup, 'tiercup', season, played)),
      cupEra(season.continental?.ko, 'continental', season, played),
      cupEra(season.clubworld, 'clubworld', season, played),
    ];
    for (const era of cups) if (era) eras.push(era);
  }
  closeRise();
  return { eras: eras.sort((a, b) => a.from.localeCompare(b.from) || a.id.localeCompare(b.id)), promotions };
}

export const clubEras = (seasons: FbSeason[], matches: StoredMatch[]): Era[] => clubRecord(seasons, matches).eras;
