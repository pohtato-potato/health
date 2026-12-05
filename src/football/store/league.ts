// The League section's read: the current season, tables for every tier, and Brabo's rating for the pyramid.
import { db } from '../../db/db';
import { dayOfLogging } from '../../domain/dates';
import { seasonRules } from '../congress/congress';
import { clubById, rememberClubs } from '../data/load';
import { parityRating } from '../engine';
import { monthAverage } from '../pyramid/oldSelves';
import { standings, type Played, type Row } from '../table';
import type { Tier } from '../types';
import { shapeOf } from '../pyramid/shape';
import { braboMatchVisibility, hideUnwatched } from '../world/spoilers';
import { OWN } from './season';
import type { DayKey } from '../../domain/dates';
import type { FbClub, FbNews, FbSave, FbSeason, StoredMatch } from './tables';

export interface League {
  save: FbSave;
  season: FbSeason;
  clubs: Map<string, FbClub>;
  tables: Record<Tier, Row[]>;
  /** Brabo's rating on the 1–100 club scale, from the last 7 matches' shapes. */
  rating: number;
  matches: StoredMatch[];
}

export function tablesFor(season: FbSeason, matches?: StoredMatch[], save?: FbSave): Record<Tier, Row[]> {
  const key = (m: Played) => JSON.stringify([m.home, m.away, m.score]);
  const legacyIds = new Map<string, string[]>();
  const watched = matches && braboMatchVisibility(matches, save);
  const awayWin = season.final && save ? seasonRules(save.congress, season.id).awayWin : 3;
  if (matches) for (const m of matches) {
    if (m.season !== season.id || m.comp !== 'league') continue;
    const [gf, ga] = m.score;
    const fixture = m.braboHome ? { home: OWN, away: m.opp, score: [gf, ga] as [number, number] }
      : { home: m.opp, away: OWN, score: [ga, gf] as [number, number] };
    const k = key(fixture);
    const ids = legacyIds.get(k) ?? [];
    ids.push(m.id);
    legacyIds.set(k, ids);
  }
  const out = {} as Record<Tier, Row[]>;
  for (const t of shapeOf(season).divisions) {
    const results = season.results[t] ?? [];
    // New rows carry their match ID. Old rows are paired by venue and the home-first score.
    const visible = watched ? hideUnwatched(results, (m) => {
      const ids = legacyIds.get(key(m));
      if (!m.matchId) return ids?.shift();
      const index = ids?.indexOf(m.matchId) ?? -1;
      if (index >= 0) ids?.splice(index, 1);
      return m.matchId;
    }, watched) : results;
    out[t] = standings(visible, Object.keys(season.tierOf).filter((id) => season.tierOf[id] === t), season.deductions, awayWin);
  }
  return out;
}

export function braboRating(matches: StoredMatch[]): number {
  const recent = [...matches].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  return recent.length ? Math.round(parityRating(monthAverage(recent.map((m) => m.values)))) : 37;
}

export async function loadLeague(): Promise<League | null> {
  const save = await db.fbSave.get('save');
  if (!save) return null;
  const season = await db.fbSeasons.get(save.season);
  if (!season) return null;
  const list = await db.fbClubs.toArray();
  rememberClubs(list);
  const all = await db.fbMatches.orderBy('date').toArray();
  const matches = all.filter((m) => m.season === save.season);
  const tables = tablesFor(season, matches, save);
  const shownSeason = season.final && matches.some((m) => m.comp === 'league' && !m.watched)
    ? { ...season, final: { ...season.final, tables } }
    : season;
  return { save, season: shownSeason, clubs: new Map(list.map((c) => [c.id, c])), tables, rating: braboRating(all), matches };
}

export type Gap = 'gap-up' | 'gap-even' | 'gap-down';
/** How a tier's rating band sits against yours: above you, at your level, or below. Words always go with the colour. */
export function gapOf(rating: number, tier: Tier, band: [number, number] = shapeOf().band(tier)): { cls: Gap; word: string } {
  const [lo, hi] = band;
  if (rating > hi) return { cls: 'gap-down', word: 'below you' };
  if (rating >= lo - 3) return { cls: 'gap-even', word: 'your level' };
  return { cls: 'gap-up', word: lo - rating > 15 ? 'far above' : 'above' };
}
export const clubColour = (id: string) => (id === OWN ? '#ff7a1a' : clubById(id).colours[0] ?? '#888888');

export interface H2H { w: number; d: number; l: number; meetings: StoredMatch[] }
/** Brabo's record against one club, over every stored match. */
export function headToHead(matches: StoredMatch[], id: string): H2H {
  const meetings = matches.filter((m) => m.opp === id).sort((a, b) => a.date.localeCompare(b.date));
  return { w: meetings.filter((m) => m.result === 'W').length, d: meetings.filter((m) => m.result === 'D').length, l: meetings.filter((m) => m.result === 'L').length, meetings };
}

export interface ClubPageData { league: League; id: string; all: StoredMatch[]; news: FbNews[]; seasons: FbSeason[] }

export function visibleNews(news: FbNews[], matches: StoredMatch[], save?: FbSave | null): FbNews[] {
  const watched = braboMatchVisibility(matches, save);
  // Result lines from saves written before every match-dependent row carried a match ID.
  const legacyIds = new Map<string, string>();
  for (const m of matches) if (!watched(m.id)) {
    legacyIds.set(`${m.date}:rival:${m.opp}`, m.id);
    legacyIds.set(`${m.date}:fade:${m.opp}`, m.id);
    legacyIds.set(`${m.date}:meeting`, m.id);
  }
  return hideUnwatched(news, (n) => n.matchIds?.find((id) => !watched(id)) ?? n.matchId ?? legacyIds.get(n.id), watched);
}

export async function loadLeagueNews(today = dayOfLogging(Date.now())) {
  return db.transaction('r', [db.fbNews, db.fbMatches, db.fbSave], async () => {
    const save = await db.fbSave.get('save');
    const matches = await db.fbMatches.orderBy('date').toArray();
    const news = visibleNews(await db.fbNews.orderBy('date').reverse().toArray(), matches, save);
    return { news, matches, today };
  });
}

export async function loadClubPage(id: string): Promise<ClubPageData | null> {
  const league = await loadLeague();
  if (!league) return null;
  const { news: visible, matches } = await loadLeagueNews();
  const all = hideUnwatched(matches, (m) => m.id, braboMatchVisibility(matches, league.save));
  const meetings = new Set(all.filter((m) => m.opp === id).map((m) => m.id));
  const news = visible.filter((n) => n.clubId === id || (n.matchId && meetings.has(n.matchId)));
  const seasons = await db.fbSeasons.toArray();
  return { league, id, all, news, seasons };
}

/** The back page: the newest headline up to today, and a call-back to an earlier result. */
export interface BackPage { headline?: FbNews; callback?: string }
export function backPage(news: FbNews[], matches: StoredMatch[], today: DayKey): BackPage {
  news = visibleNews(news, matches);
  matches = hideUnwatched(matches, (m) => m.id, braboMatchVisibility(matches));
  // Finding 11 (O40): the arrival in the new world is the news on its day, and callbacks stay inside the new world.
  const arrival = news.find((n) => n.id.endsWith(':redrawn') && n.date <= today);
  const isArrival = (n: FbNews) => n === arrival;
  const headline = news.filter((n) => (n.kind === 'back' || isArrival(n)) && n.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || Number(isArrival(b)) - Number(isArrival(a)) || b.id.localeCompare(a.id))[0];
  if (!headline) return {};
  if (isArrival(headline)) {
    const money = news.find((n) => n.id === `${headline.date}:arrival-money`);
    return money ? { headline, callback: money.text } : { headline };
  }
  const m = headline.matchId ? matches.find((x) => x.id === headline.matchId) : undefined;
  const before = matches.filter((x) => x.date < (m?.date ?? headline.date) && x.comp !== 'friendly' && (!arrival || x.date >= arrival.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  const past = (m && before.find((x) => x.opp === m.opp)) ?? before[0];
  if (!past) return { headline };
  const opp = clubById(past.opp).name;
  const s = past.score;
  const verb = past.result === 'W' ? `beat ${opp} ${s[0]}–${s[1]}` : past.result === 'L' ? `lost ${s[0]}–${s[1]} to ${opp}` : `drew ${s[0]}–${s[1]} with ${opp}`;
  const when = m && past.opp === m.opp ? 'Last time they met' : 'The match before';
  return { headline, callback: `${when}, Brabo ${verb} (season ${past.season}, day ${past.day}).` };
}
