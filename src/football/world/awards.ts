import type { DayKey } from '../../domain/dates';
import { ageAt } from './time';
import { markOf } from './match';
import { pushStory, story } from './stories';
import { awardCard } from '../store/tree';
import type { World } from '../store/play';
import type { AwardIssue } from '../store/tables';
import { peopleAt } from './people';
import { hiddenPlayerGoals } from '../store/league';
import { braboMatchVisibility } from './spoilers';
import { OWN } from '../store/season';
import type { Person, Story } from './types';

export type AwardKind = Extract<Story['facts'], { kind: 'award' }>['award'];

/** One player's season (or month) so far. `habit` rows stand for a habit player; their `id` is the habit id. */
export interface AwardRow {
  id: string;
  habit: boolean;
  tier: number;
  games: number;
  /** The sum of match marks, on 3a's `markOf` scale. Mean mark × games is this sum. */
  marks: number;
  goals: number;
  age?: number;
}

export interface ManagerRow { id: string; habit?: boolean; value: number }
export interface Ranked { id: string; habit: boolean; value: number }
export interface Award { award: AwardKind; tier?: number; ranked: Ranked[] }

export const SEASON_MIN_GAMES = 6;
export const MONTH_MIN_GAMES = 2;
const TOP = 5;
const YOUNG = 21;

const round1 = (n: number) => Math.round(n * 10) / 10;
const byValue = (a: Ranked & { tie: number }, b: Ranked & { tie: number }) =>
  b.value - a.value || b.tie - a.tie || a.id.localeCompare(b.id);
const top = (rows: (Ranked & { tie: number })[]): Ranked[] =>
  rows.sort(byValue).slice(0, TOP).map(({ id, habit, value }) => ({ id, habit, value }));

function playerAwards(rows: AwardRow[], minGames: number): Award[] {
  const out: Award[] = [];
  const rated = rows.filter((r) => r.games >= minGames);
  for (const tier of [...new Set(rated.map((r) => r.tier))].sort((a, b) => a - b)) {
    out.push({ award: 'player', tier, ranked: top(rated.filter((r) => r.tier === tier)
      .map((r) => ({ id: r.id, habit: r.habit, value: round1(r.marks), tie: r.goals }))) });
  }
  // The Golden Boot has no minimum: goals are goals, across every division.
  const scorers = rows.filter((r) => r.goals > 0);
  if (scorers.length) out.push({ award: 'boot', ranked: top(scorers.map((r) => ({ id: r.id, habit: r.habit, value: r.goals, tie: r.marks }))) });
  const young = rated.filter((r) => r.age !== undefined && r.age <= YOUNG);
  if (young.length) out.push({ award: 'young', ranked: top(young.map((r) => ({ id: r.id, habit: r.habit, value: round1(r.marks), tie: r.goals }))) });
  return out;
}

/** Player of the season by division, the Golden Boot, the young player and the manager. Habit players stand with the rest. */
export function seasonAwards(rows: AwardRow[], managers: ManagerRow[] = []): Award[] {
  const out = playerAwards(rows, SEASON_MIN_GAMES);
  // Managers are real people only: a habit can never be one.
  const real = managers.filter((m) => !m.habit);
  if (real.length) out.push({ award: 'manager', ranked: top(real.map((m) => ({ id: m.id, habit: false, value: m.value, tie: 0 }))) });
  return out;
}

/** The same for one month: rows are what each player did in the month. */
export function monthAwards(rows: AwardRow[]): Award[] {
  return playerAwards(rows, MONTH_MIN_GAMES);
}

const LABEL: Record<AwardKind, string> = {
  player: 'player of the season', boot: 'Golden Boot', young: 'young player of the season', manager: 'manager of the season',
};
const MONTH_LABEL: Record<AwardKind, string> = {
  player: 'player of the month', boot: 'top scorer of the month', young: 'young player of the month', manager: 'manager of the month',
};
const PLACE = ['', 'winner', 'second', 'third'];

type AwardWorld = Pick<World, 'save' | 'news' | 'stories' | 'roster' | 'squad' | 'people' | 'season' | 'matches' | 'past'>;

function habitName(w: AwardWorld, id: string): string {
  return w.roster.get(id)?.name ?? w.squad.find((y) => y.id === id)?.name ?? w.people.get(`habit:${id}`)?.name ?? id;
}

function nameOf(w: AwardWorld, r: Ranked): string {
  return r.habit ? habitName(w, r.id) : w.people.get(r.id)?.name ?? r.id;
}

/**
 * Print the awards: keep every top 3 for the Awards page, and write a story and an album card for each habit player
 * in a top 3. Safe to call twice for the same day: the story id and the card record are stable.
 */
export function writeAwards(w: AwardWorld, date: DayKey, awards: Award[], period: 'season' | 'month'): void {
  if (!awards.length) return;
  const season = w.season.id;
  const issue: AwardIssue = {
    date, season, period,
    awards: awards.map((a) => ({
      award: a.award, ...(a.tier !== undefined ? { tier: a.tier } : {}),
      ranked: a.ranked.map((r) => ({ ...r, name: nameOf(w, r) })),
    })),
  };
  const kept = (w.save.worldAwards ?? []).filter((x) => x.season >= season - 1 && !(x.date === date && x.period === period));
  w.save.worldAwards = [...kept, issue];
  const label = period === 'month' ? MONTH_LABEL : LABEL;
  for (const a of awards) {
    a.ranked.slice(0, 3).forEach((r, i) => {
      if (!r.habit) return;
      const place = i + 1;
      pushStory(w, story(date, { kind: 'award', award: a.award, place, id: r.id, habit: true, season, ...(period === 'month' ? { period } : {}) }, {
        weight: 90, subjects: { clubs: [OWN], people: [], habits: [r.id] },
      }));
      awardCard(w, date, 'award', `${habitName(w, r.id)}, ${PLACE[place]} for ${label[a.award]}`, `${season}:${period}:${a.award}:${r.id}`);
    });
  }
}

/** A habit player's id is his habit id; a world person's is his own. */
const keyOf = (p: Person) => p.habitId ?? p.id;

type RowWorld = Pick<World, 'people' | 'season' | 'matches' | 'past' | 'squad' | 'save'> & Partial<Pick<World, 'roster'>>;

/** Brabo's own matches this season: games, marks and goals for those who played, on `markOf`'s scale. */
function braboRows(w: RowWorld): Map<string, { games: number; marks: number; goals: number; real: boolean }> {
  const rows = new Map<string, { games: number; marks: number; goals: number; real: boolean }>();
  const all = [...w.past, ...w.matches];
  // A match the owner has not watched tells nothing: not its goals, not its marks.
  const watched = braboMatchVisibility(all, w.save);
  for (const m of all) {
    if (m.season !== w.season.id || m.comp === 'friendly' || !m.xi?.length || !watched(m.id)) continue;
    for (const place of m.xi) {
      // A loaned-in world player has his own row; only roster and academy players are habits.
      const realId = place.player.match(/^(?:youth:)?real:(.+)$/)?.[1];
      if (!realId && w.roster && !w.roster.has(place.player) && !w.squad.some((y) => y.id === place.player)) continue;
      const real = place.player.match(/^(?:youth:)?real:(.+)$/)?.[1];
      const key = real ?? place.player;
      const goals = (m.credits ?? []).filter((c) => c.kind === 'goal' && c.player === place.player).length;
      const row = rows.get(key) ?? { games: 0, marks: 0, goals: 0, real: Boolean(real) };
      row.games++;
      row.goals += goals;
      row.marks += markOf(place.rating, goals, m.score[1], m.result);
      rows.set(key, row);
    }
  }
  return rows;
}

/** Everyone who has played this season, world and Brabo, as award rows. Habit players merge into one row. */
export function awardRows(w: RowWorld): AwardRow[] {
  const activation = w.save.switch3a;
  const seedDate = activation?.seedDate ?? activation?.on ?? '';
  const since = w.season.id - (activation?.season ?? w.season.id);
  const out = new Map<string, AwardRow>();
  const add = (id: string, habit: boolean, tier: number | undefined, games: number, marks: number, goals: number, age?: number) => {
    if (tier === undefined || (!games && !goals)) return;
    const row = out.get(id);
    if (row) {
      row.games += games; row.marks += marks; row.goals += goals;
      if (row.age === undefined) row.age = age;
    } else out.set(id, { id, habit, tier, games, marks, goals, age });
  };
  const brabo = braboRows(w);
  const hidden = hiddenPlayerGoals([...w.past, ...w.matches], w.save).get(w.season.id);
  const braboTier = w.season.tierOf[OWN];
  for (const p of w.people.values()) {
    if ((p.kind !== 'player' && p.kind !== 'youth') || p.retired !== null) continue;
    const here = p.clubId === 'brabo' || p.clubId === OWN ? braboTier : p.clubId ? w.season.tierOf[p.clubId] : undefined;
    const age = seedDate ? ageAt(p, since, seedDate) : undefined;
    const real = brabo.get(p.id);
    const goals = Math.max(0, p.season.goals - (hidden?.get(p.id) ?? 0));
    if (p.habitId) {
      add(keyOf(p), true, here ?? braboTier, p.season.apps, p.season.marks ?? 0, goals, age);
    } else {
      // His Brabo goals and games are already in `p.season` (3a records them); only his Brabo marks are not.
      add(p.id, false, here ?? (real ? braboTier : undefined), p.season.apps, (p.season.marks ?? 0) + (real?.marks ?? 0), goals, age);
    }
  }
  const academy = new Set(w.squad.filter((y) => y.status === 'growing' || y.status === 'promoted').map((y) => y.id));
  for (const [id, r] of brabo) {
    if (r.real && w.people.has(id)) continue; // counted with his own row above
    const person = w.people.get(`habit:${id}`);
    add(id, true, braboTier, r.games, r.marks, r.goals, person && seedDate ? ageAt(person, since, seedDate) : academy.has(id) ? 18 : undefined);
  }
  return [...out.values()];
}

/** Managers' season: places gained on where the club's rating said it would finish. Real managers only. */
export function managerRows(w: Pick<World, 'people'>, tables: Record<number, { id: string; pts: number }[]>, expected: Map<string, number>): ManagerRow[] {
  const out: ManagerRow[] = [];
  for (const rows of Object.values(tables)) {
    rows.forEach((row, i) => {
      if (row.id === OWN) return;
      const manager = [...peopleAt(w.people, row.id)].find((p) => p.kind === 'manager');
      if (!manager) return;
      out.push({ id: manager.id, value: Math.round(((expected.get(row.id) ?? i + 1) - (i + 1) + row.pts / 1000) * 1000) / 1000 });
    });
  }
  return out;
}

/** What each player did since the last monthly award, so the month's awards read only that month. */
export function monthRows(rows: AwardRow[], base: Record<string, [number, number, number]> = {}): AwardRow[] {
  return rows.flatMap((r) => {
    const [games = 0, marks = 0, goals = 0] = base[r.id] ?? [];
    const month = { ...r, games: r.games - games, marks: round1(r.marks - marks), goals: r.goals - goals };
    return month.games > 0 || month.goals > 0 ? [month] : [];
  });
}

export const baseOf = (rows: AwardRow[]): Record<string, [number, number, number]> =>
  Object.fromEntries(rows.map((r) => [r.id, [r.games, r.marks, r.goals] as [number, number, number]]));

/** The season turn: awards from the season just played, before the new season resets everyone. */
export function seasonAwardsDay(w: World, date: DayKey, tables: Record<number, { id: string; pts: number }[]>, expected: Map<string, number>): void {
  const rows = awardRows(w);
  writeAwards(w, date, seasonAwards(rows, managerRows(w, tables, expected)), 'season');
}

/** The 1st of the month: awards for the month just gone, then a new base for the next. */
export function monthAwardsDay(w: World, date: DayKey): void {
  const rows = awardRows(w);
  const month = monthRows(rows, w.season.awardBase);
  writeAwards(w, date, monthAwards(month), 'month');
  w.season.awardBase = baseOf(rows);
}
