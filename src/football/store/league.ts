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
import { availablePlayer, xiOf } from '../world/people';
import { maskSackings } from '../world/sackings';
import { visibleStories } from '../world/stories';
import type { Person, Story, WorldMatch } from '../world/types';
import { managerQuote } from '../look/clubPageQuote';
import { OWN } from './season';
import { waitingOf } from './waiting';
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

// A waiting fixture has the same identity and teams, but its result never leaves the read layer.
export interface ClubFixture extends Omit<WorldMatch, 'score'> {
  score?: WorldMatch['score'];
  round?: string;
  date?: DayKey;
}

export interface ClubWorld {
  fixtures: ClubFixture[];
  xi: Person[];
  /** Everyone available to play for the club, best first (the eleven among them), with unwatched goals taken off. */
  squad: Person[];
  /** Every person at the club, for shirt numbers: the same set the person page numbers from. */
  everyone: Person[];
  manager?: Person;
  pastManagers: { id: string; name: string; from: string; to?: string }[];
  news: Story[];
  names: Map<string, string>;
}

export function hiddenPlayerGoals(matches: StoredMatch[], save?: FbSave): Map<number, Map<string, number>> {
  const watched = braboMatchVisibility(matches, save);
  const counts = new Map<number, Map<string, number>>();
  for (const match of matches) {
    if (watched(match.id)) continue;
    for (const credit of match.credits ?? []) {
      // Brabo's own real players, and the opponents who scored against Brabo (their person id is the credit's player).
      if (credit.kind !== 'goal' && credit.kind !== 'opp-goal') continue;
      const person = credit.kind === 'opp-goal' ? credit.player : credit.player.match(/^(?:youth:)?real:(.+)$/)?.[1];
      if (!person) continue;
      const season = counts.get(match.season) ?? new Map<string, number>();
      season.set(person, (season.get(person) ?? 0) + 1);
      counts.set(match.season, season);
    }
  }
  return counts;
}

export async function clubWorld(clubId: string): Promise<ClubWorld> {
  return db.transaction('r', [db.fbSave, db.fbWorldMatches, db.fbMatches, db.fbPeople, db.fbStories, db.fbPlayers, db.fbSquad], async () => {
    const save = await db.fbSave.get('save');
    const personClubId = clubId === OWN ? 'brabo' : clubId;
    const isClub = (id: string) => id === clubId || id === personClubId;
    const atClub = (m: { home: string; away: string }) => isClub(m.home) || isClub(m.away);
    const own = await db.fbMatches.toArray();
    const watched = braboMatchVisibility(own, save);
    const publicOwn = new Set(hideUnwatched(own, (m) => m.id, watched).map((m) => m.id));
    const fixtures = new Map<string, ClubFixture>();
    // A club that knocked Brabo out of a cup tells that by playing on: its later ties wait for the unseen match.
    const knockedOut = own.filter((m) => !watched(m.id) && m.result === 'L' && (m.comp === 'bigcup' || m.comp === 'tiercup'));
    const gives = (m: WorldMatch) => knockedOut.some((k) => k.season === m.season && k.comp === m.comp && (k.opp === m.home || k.opp === m.away));
    for (const m of await db.fbWorldMatches.filter(atClub).toArray()) {
      // World match IDs carry the logging date, including event days when the season day resets.
      const date = m.id.match(/^\d+:(\d{4}-\d{2}-\d{2}):/)?.[1];
      fixtures.set(m.id, gives(m) ? { ...m, date, score: undefined, scorers: [], cards: [] } : { ...m, date });
    }
    const names = new Map<string, string>();
    for (const m of own.filter(atClub)) {
      const fixture = { id: m.id, date: m.date, season: m.season, day: m.day, comp: m.comp, round: m.round, home: m.home, away: m.away };
      const scorers: WorldMatch['scorers'] = [];
      const visible = publicOwn.has(m.id);
      if (visible) for (const c of m.credits ?? []) {
        if (c.kind !== 'goal' && c.kind !== 'opp-goal') continue;
        const chance = m.events.chances[c.i];
        if (!chance) continue;
        names.set(c.player, c.name);
        scorers.push({ personId: c.player, minute: chance.minute });
      }
      const braboHome = m.home === OWN || m.home === 'brabo';
      const score: WorldMatch['score'] | undefined = visible ? (braboHome ? m.score : [m.score[1], m.score[0]]) : undefined;
      fixtures.set(m.id, { ...fixture, scorers, cards: [], score });
    }
    for (const { id, date, season, prep } of waitingOf(save)) {
      if (!atClub(prep)) continue;
      const { home, away, day, comp, round } = prep;
      fixtures.set(id, { id, date, season, home, away, day, comp, round, scorers: [], cards: [] });
    }
    const ordered = [...fixtures.values()].sort((a, b) => b.season - a.season
      || (b.date ?? '').localeCompare(a.date ?? '') || b.day - a.day || b.id.localeCompare(a.id));

    const people = await db.fbPeople.where('clubId').equals(personClubId).toArray();
    const knownOwn = new Set(own.map((m) => m.id));
    // A sacking told by a Brabo match not yet watched: he is still in the job, and the one who replaces him waits.
    const managers = maskSackings(await db.fbPeople.where('kind').anyOf('manager', 'free').toArray(), (id) => knownOwn.has(id) && watched(id));
    const manager = managers.find((p) => p.kind === 'manager' && p.clubId === personClubId && p.retired === null && p.clubs.at(-1)?.to === undefined);
    const pastManagers = managers.filter((p) => p.kind === 'manager' || p.sackedSeason !== undefined)
      .flatMap((p) => p.clubs.filter((s) => isClub(s.clubId) && s.to !== undefined).map(({ from, to }) => ({ id: p.id, name: p.name, from, to })))
      .sort((a, b) => b.from.localeCompare(a.from));
    const stories = await db.fbStories.orderBy('date').reverse().filter((s) => s.subjects.clubs.some(isClub)).toArray();
    const news = visibleStories(stories, (id) => knownOwn.has(id) && watched(id));
    const ids = [...new Set([...ordered.flatMap((m) => m.scorers.map((s) => s.personId)), ...news.flatMap((s) => s.subjects.people)])];
    for (const p of await db.fbPeople.bulkGet(ids)) if (p) names.set(p.id, p.name);
    const habits = [...new Set(news.flatMap((s) => s.subjects.habits))];
    for (const p of await db.fbPlayers.bulkGet(habits)) if (p) names.set(p.id, p.name);
    for (const p of await db.fbSquad.bulkGet(habits)) if (p) names.set(p.id, p.name);
    const hidden = save && hiddenPlayerGoals(own, save).get(save.season);
    const unseen = (p: Person) => {
      const goals = hidden?.get(p.id) ?? 0;
      return goals ? { ...p, season: { ...p.season, goals: Math.max(0, p.season.goals - goals) } } : p;
    };
    const xi = xiOf(people, personClubId).map(unseen);
    const squad = people.filter(availablePlayer).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name)).map(unseen);
    return { fixtures: ordered, xi, squad, everyone: people, manager, pastManagers, news, names };
  });
}

export interface ClubPageData {
  league: League; id: string; all: StoredMatch[]; news: FbNews[]; seasons: FbSeason[]; world: ClubWorld;
  /** The day the page was read, which seeds the manager's line. */
  today?: DayKey;
  /** The manager's line, picked as his own page picks it. */
  quote?: { text: string; fromFill: boolean };
}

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
  const [seasons, world] = await Promise.all([db.fbSeasons.toArray(), clubWorld(id)]);
  const today = dayOfLogging(Date.now());
  const { manager } = world;
  const quote = manager ? managerQuote({
    save: league.save, name: manager.name, clubId: id === OWN ? undefined : id, today,
    matches: matches.map((m) => ({ id: m.id, opp: m.opp, date: m.date, result: m.result })),
    watched: braboMatchVisibility(matches, league.save), waitingClubs: waitingOf(league.save).flatMap((w) => [w.prep.home, w.prep.away]),
  }) : undefined;
  return { league, id, all, news, seasons, world, today, quote };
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
