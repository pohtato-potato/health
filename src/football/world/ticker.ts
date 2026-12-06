import { db } from '../../db/db';
import { dayOfLogging, type DayKey } from '../../domain/dates';
import { daysOf, leagueMatchdays } from '../calendar';
import { seasonRules } from '../congress/congress';
import { clubById, rememberClubs } from '../data/load';
import { shapeOf, worldOf } from '../pyramid/shape';
import { OWN } from '../store/season';
import type { FbSeason } from '../store/tables';
import { waitingOf } from '../store/waiting';
import { standings, type Played, type Row } from '../table';
import type { Tier } from '../types';
import type { Person, WorldMatch } from './types';

export interface TickerRow { id: string; home: string; away: string; score: [number, number] }
export type SideOf = (m: WorldMatch, personId: string) => 0 | 1;

/** After 90 the stored minutes run to 95: this is "full time". */
export const FULL_TIME = 999;

/** The score of each match at `minute`, replayed from the stored scorer minutes. Own goals count for the other side. */
export function tickerAt(matches: WorldMatch[], minute: number, sideOf: SideOf): TickerRow[] {
  return matches.map((m) => {
    const score: [number, number] = [0, 0];
    for (const s of m.scorers) {
      if (s.minute > minute) continue;
      const side = sideOf(m, s.personId);
      score[s.own ? 1 - side : side]++;
    }
    return { id: m.id, home: m.home, away: m.away, score };
  });
}

/**
 * The clubs a last matchday can still decide, from the table before the day: a club within one win (3 points) of
 * either side of the title line, the promotion line or the relegation line.
 */
export function deciding(table: Row[], upDown: number): Set<string> {
  const n = table.length;
  const lines = [1, upDown, n - upDown].filter((p) => p >= 1 && p < n);
  const out = new Set<string>();
  for (const line of lines) {
    const above = table[line - 1].pts, below = table[line].pts;
    for (const r of table) if (Math.abs(r.pts - above) <= 3 || Math.abs(r.pts - below) <= 3) out.add(r.id);
  }
  return out;
}

/** The matches that matter, from a division's table before the day. A match matters when either side is deciding. */
export function mattering(matches: WorldMatch[], tables: Record<number, Row[]>, tierOf: Record<string, number>, upDown: number): WorldMatch[] {
  const live = new Map<number, Set<string>>();
  return matches.filter((m) => {
    const tier = tierOf[m.home];
    if (!tier || tables[tier] === undefined) return false;
    if (!live.has(tier)) live.set(tier, deciding(tables[tier], upDown));
    return live.get(tier)!.has(m.home) || live.get(tier)!.has(m.away);
  });
}

export interface FinalDay {
  date: DayKey;
  matches: WorldMatch[];
  sideOf: SideOf;
  /** Brabo's own match: playing until watched. */
  brabo?: { home: string; away: string; id: string; score?: [number, number] };
  names: (id: string) => string;
}

/** The last league matchday of this season, from the tables before it. */
export function finalMatchday(season: FbSeason): { day: number; matchday: number } | undefined {
  const wv = worldOf(season);
  const last = leagueMatchdays(wv);
  const plan = daysOf(wv).find((d) => d.kind === 'league' && d.matchday === last);
  return plan ? { day: plan.day, matchday: last } : undefined;
}

export function tablesBefore(season: FbSeason, matchday: number, awayWin = 3): Record<number, Row[]> {
  const out: Record<number, Row[]> = {};
  for (const t of shapeOf(season).divisions) {
    const day = new Set(season.fixtures[t][matchday - 1].map(([h, a]) => `${h}:${a}`));
    const results: Played[] = season.results[t].filter((r) => !day.has(`${r.home}:${r.away}`));
    out[t] = standings(results, Object.keys(season.tierOf).filter((id) => season.tierOf[id] === t), season.deductions, awayWin);
  }
  return out;
}

/** The side a scorer was on: the club of the stint that covers the match's day, not any club he has ever had. */
export function sideOfPeople(people: Map<string, Person>): SideOf {
  return (m, id) => {
    const day = m.id.split(':')[1] ?? '';
    const stint = people.get(id)?.clubs.find((c) => c.from <= day && (c.to === undefined || c.to > day))
      ?? people.get(id)?.clubs.at(-1);
    return stint?.clubId === m.away ? 1 : 0;
  };
}

/** The final day's matches that matter, when it is the last league matchday and Brabo's match is still to come or today. */
export async function loadFinalDay(today: DayKey = dayOfLogging(Date.now())): Promise<FinalDay | null> {
  const save = await db.fbSave.get('save');
  const season = save && await db.fbSeasons.get(save.season);
  if (!save || !season?.world) return null;
  const last = finalMatchday(season);
  if (!last) return null;
  const waiting = waitingOf(save).find((p) => p.season === season.id && p.prep.comp === 'league' && p.prep.matchday === last.matchday);
  const date = season.dates[last.day];
  if (!waiting && date !== today) return null;
  rememberClubs(await db.fbClubs.toArray());
  const rows = (await db.fbWorldMatches.where('season').equals(season.id).toArray()).filter((m) => m.comp === 'league' && m.day === last.day);
  if (!rows.length) return null;
  const upDown = seasonRules(save.congress, season.id).upDown;
  const matches = mattering(rows, tablesBefore(season, last.matchday), season.tierOf, upDown);
  const ids = [...new Set(matches.flatMap((m) => m.scorers.map((s) => s.personId)))];
  const people = new Map((await db.fbPeople.bulkGet(ids)).flatMap((p) => p ? [[p.id, p] as const] : []));
  const played = await db.fbMatches.where('season').equals(season.id).filter((m) => m.comp === 'league' && m.day === last.day).first();
  const braboHome = waiting?.prep.braboHome ?? played?.braboHome ?? true;
  const opp = waiting?.prep.oppId ?? played?.opp;
  return {
    date: date ?? today, matches, sideOf: sideOfPeople(people),
    brabo: opp ? {
      id: waiting?.id ?? played!.id, home: braboHome ? OWN : opp, away: braboHome ? opp : OWN,
      // Brabo's score is shown only once the match is watched.
      ...(!waiting && played?.watched ? { score: braboHome ? played.score : [played.score[1], played.score[0]] as [number, number] } : {}),
    } : undefined,
    names: (id) => { try { return clubById(id).name; } catch { return id; } },
  };
}

export type { Tier };
