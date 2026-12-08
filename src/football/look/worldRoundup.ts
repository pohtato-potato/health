import { db } from '../../db/db';
import { addDays, dayOfLogging, daysBetween, type DayKey } from '../../domain/dates';
import { rememberClubs } from '../data/load';
import { braboMatchVisibility } from '../world/spoilers';
import { loadWorldDesk, type PrintedIssue, type PrintedItem } from '../world/desk';
import { sideOfPeople } from '../world/ticker';
import type { Person, WorldMatch } from '../world/types';
import { highlightsOf, type HGoal, type HMatch, type Highlight } from './worldHighlights';
import { braboMatchTile, goalsOfWorldMatch, type Tile, type TileGoal } from './worldTiles';

/** Reads for the round-up and the front page: the tiles of result stories, and an issue's highlights. */

/** A world match's date is part of its id: `season:YYYY-MM-DD:...`. */
export const dateOfMatchId = (id: string): string | undefined => id.match(/^\d+:(\d{4}-\d{2}-\d{2}):/)?.[1];

/**
 * The day the next round-up comes out, from `today` on. The desk prints one on every third day from the day the world
 * switched on: the day `on` is the first of three, so the first issue is `on` + 2 (the same rule as `buildRoundup`).
 */
export function nextRoundupDate(on: DayKey, today: DayKey): DayKey {
  const from = today < on ? on : today;
  const wait = (3 - ((daysBetween(on, from) + 1) % 3)) % 3;
  return addDays(from, wait);
}

/** The days of an issue: the day it came out and the two before it. */
export const issueDays = (date: DayKey): [DayKey, DayKey] => [addDays(date, -2), date];

/** A tile for each result or giant story in `items`, by story id. Stories that show a Brabo match are already hidden until it is watched. */
export async function loadTiles(items: PrintedItem[]): Promise<Record<string, Tile>> {
  const refs = items.flatMap((item) => {
    const f = item.facts;
    return f && (f.kind === 'result' || f.kind === 'giant') ? [{ item, f }] : [];
  });
  if (!refs.length) return {};
  const ids = [...new Set(refs.map((r) => r.f.matchId))];
  const world = new Map((await db.fbWorldMatches.bulkGet(ids)).flatMap((m) => m ? [[m.id, m] as const] : []));
  const own = new Map((await db.fbMatches.bulkGet(ids.filter((id) => !world.has(id)))).flatMap((m) => m ? [[m.id, m] as const] : []));
  const personIds = [...new Set([...world.values()].flatMap((m) => m.scorers.map((s) => s.personId)))];
  const people = new Map<string, Person>((await db.fbPeople.bulkGet(personIds)).flatMap((p) => p ? [[p.id, p] as const] : []));
  const sideOf = sideOfPeople(people);
  const habits = new Set(await db.fbPlayers.toCollection().primaryKeys() as string[]);
  const out: Record<string, Tile> = {};
  for (const { item, f } of refs) {
    const w = world.get(f.matchId), b = own.get(f.matchId);
    if (w) out[item.id] = { id: w.id, home: w.home, away: w.away, score: w.score, goals: goalsOfWorldMatch(w, sideOf, (id) => people.get(id)?.name) };
    else if (b) out[item.id] = braboMatchTile(b, habits);
    else if (f.kind === 'result') out[item.id] = { id: f.matchId, home: f.home, away: f.away, score: f.score, goals: [] };
    else out[item.id] = { id: f.matchId, home: f.winner, away: f.loser, score: f.score, goals: [] };
  }
  return out;
}

const hgoal = (g: TileGoal): HGoal => ({
  who: g.link ? `${g.link.kind}:${g.link.id}` : g.name, name: g.name, side: g.side, ...(g.own ? { own: true } : {}),
  ...(g.link ? { link: g.link as HGoal['link'] } : {}),
});

/**
 * The highlights of each issue, from its three days, every division, watched matches only. An issue older than the
 * oldest season still held has none, rather than wrong ones.
 */
export async function loadHighlights(dates: DayKey[]): Promise<Record<string, Highlight[]>> {
  const out: Record<string, Highlight[]> = {};
  if (!dates.length) return out;
  const save = await db.fbSave.get('save');
  const first = (await db.fbWorldMatches.orderBy('season').first())?.season;
  const kept = first === undefined ? undefined : (await db.fbSeasons.get(first))?.start;
  const sorted = [...dates].sort();
  const from = issueDays(sorted[0])[0], to = sorted.at(-1)!;
  // Only the matches inside the issues' days: the date is in a world match's id, so the rest are never read for people.
  const rows = (await db.fbWorldMatches.where('season').aboveOrEqual(first ?? 0).toArray()).filter((m) => {
    const on = dateOfMatchId(m.id);
    return m.comp === 'league' && on !== undefined && on >= from && on <= to;
  });
  const everyOwn = await db.fbMatches.toArray();
  const mine = everyOwn.filter((m) => m.comp === 'league' && m.date >= from && m.date <= to);
  const visible = braboMatchVisibility(everyOwn, save);
  const personIds = [...new Set(rows.flatMap((m) => m.scorers.map((s) => s.personId)))];
  const people = new Map<string, Person>((await db.fbPeople.bulkGet(personIds)).flatMap((p) => p ? [[p.id, p] as const] : []));
  const sideOf = sideOfPeople(people);
  const habits = new Set(await db.fbPlayers.toCollection().primaryKeys() as string[]);
  rememberClubs(await db.fbClubs.toArray());
  const all: HMatch[] = [
    ...rows.flatMap((m: WorldMatch) => {
      const date = dateOfMatchId(m.id);
      return date ? [{ id: m.id, date, comp: m.comp, home: m.home, away: m.away, score: m.score,
        goals: goalsOfWorldMatch(m, sideOf, (id) => people.get(id)?.name).map(hgoal) }] : [];
    }),
    ...mine.filter((m) => m.watched && visible(m.id)).map((m) => {
      const t = braboMatchTile(m, habits);
      return { id: m.id, date: m.date, comp: m.comp, home: t.home, away: t.away, score: t.score, goals: t.goals.map(hgoal) };
    }),
  ];
  for (const date of dates) {
    const [a, b] = issueDays(date);
    if (kept !== undefined && a < kept) { out[date] = []; continue; }
    out[date] = highlightsOf(all.filter((m) => m.date >= a && m.date <= b));
  }
  return out;
}

export interface WorldRoundupData {
  /** When the first round-up comes, while none has. */
  first?: DayKey;
  issues: PrintedIssue[];
  tiles: Record<string, Tile>;
  highlights: Record<string, Highlight[]>;
}

/** What one issue's body needs besides its items: its tiles and highlights. Read when the issue is opened. */
export async function loadIssueExtras(issue: PrintedIssue): Promise<{ tiles: Record<string, Tile>; highlights: Highlight[] }> {
  return { tiles: await loadTiles(issue.items), highlights: (await loadHighlights([issue.date]))[issue.date] ?? [] };
}

/** The round-up page: every issue's head, and the newest (the one that is open) with its tiles and highlights. */
export async function loadWorldRoundup(today?: DayKey): Promise<WorldRoundupData> {
  const desk = await loadWorldDesk(today);
  const newest = desk.roundups.slice(0, 1);
  const items = newest.flatMap((issue) => issue.items);
  const on = desk.roundups.length ? undefined : (await db.fbSave.get('save'))?.switch3a?.on;
  return {
    ...(on ? { first: nextRoundupDate(on, today ?? dayOfLogging(Date.now())) } : {}),
    issues: desk.roundups,
    tiles: await loadTiles(items),
    highlights: await loadHighlights(newest.map((issue) => issue.date)),
  };
}
