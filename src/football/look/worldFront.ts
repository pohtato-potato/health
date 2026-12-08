import { db } from '../../db/db';
import { dayOfLogging, type DayKey } from '../../domain/dates';
import { seasonLength } from '../calendar';
import { seasonRules } from '../congress/congress';
import { clubById, rememberClubs } from '../data/load';
import { shapeOf, worldOf } from '../pyramid/shape';
import { OWN } from '../store/season';
import { fixtureFor } from '../store/tonight';
import { waitingOf } from '../store/waiting';
import { loadWorldDesk, type PrintedIssue, type PrintedItem } from '../world/desk';
import { braboMatchVisibility } from '../world/spoilers';
import { loadTiles } from './worldRoundup';
import { lastMatchday, moveWords, topMoves, whoMoved } from './worldMoved';
import type { Tile } from './worldTiles';

/** The World front page's data: the lead, who moved, Brabo's next match. The page only draws it. */

const clubName = (id: string): string => { try { return clubById(id).name; } catch { return id; } };

/**
 * The clubs a story is about, the one that colours its card first. A result is about its winner (then the other side);
 * a move about the club he joined; a person's story about his club; anything else about the clubs it names.
 */
export function clubsOf(item: Pick<PrintedItem, 'facts' | 'who'>): string[] {
  const f = item.facts;
  let ids: string[] = [];
  if (f?.kind === 'result') ids = f.score[1] > f.score[0] ? [f.away, f.home] : [f.home, f.away];
  else if (f?.kind === 'giant') ids = [f.winner, f.loser];
  else if (f && 'to' in f && typeof f.to === 'string') ids = [f.to];
  else if (f && 'clubId' in f && typeof f.clubId === 'string') ids = [f.clubId];
  const named = (item.who ?? []).filter((w) => w.kind === 'club').map((w) => w.id);
  return [...new Set([...ids, ...named])];
}

export interface MovedRow { id: string; name: string; from: number; to: number; words: string; up: boolean }
export interface MovedGroup { tier: number; name: string; rows: MovedRow[] }
export interface NextMatch { home: string; away: string; names: [string, string]; line: string }
export interface Lead {
  /** The lead is a match: the score bug shows it. */
  tile?: Tile;
  /** Not a match: the crests of the clubs it names, if any. */
  crests: string[];
}

export interface WorldFrontData {
  front: PrintedIssue | null;
  taken?: string;
  lead?: Lead;
  moved: MovedGroup[];
  next?: NextMatch;
}

/** "Day 17 · away · last time 2–0 to us": the day, the venue, and how it went last time when that was watched. */
export function nextLine(f: { day: number; comp: string; round?: string; braboHome: boolean }, last?: { for: number; against: number }): string {
  const venue = f.comp === 'league' ? (f.braboHome ? 'home' : 'away') : f.braboHome ? 'home' : '';
  const before = !last ? '' : last.for > last.against ? `last time ${last.for}–${last.against} to us`
    : last.for < last.against ? `last time ${last.against}–${last.for} to them` : `last time ${last.for}–${last.against}`;
  return [`Day ${f.day}`, f.comp === 'league' ? '' : f.round ?? '', venue, before].filter(Boolean).join(' · ');
}

const nothing: WorldFrontData = { front: null, moved: [] };

export async function loadWorldFront(today: DayKey = dayOfLogging(Date.now())): Promise<WorldFrontData> {
  const desk = await loadWorldDesk(today);
  const front = desk.front;
  const headline = front && front.headline !== false ? front.items[0] : undefined;
  const tile = headline ? (await loadTiles([headline]))[headline.id] : undefined;
  const lead: Lead | undefined = headline ? { tile, crests: tile ? [] : clubsOf(headline).slice(0, 2) } : undefined;
  const base = { ...nothing, front, taken: desk.taken, lead };

  const save = await db.fbSave.get('save');
  const season = save && await db.fbSeasons.get(save.season);
  if (!save || !season) return base;
  rememberClubs(await db.fbClubs.toArray());
  const matches = await db.fbMatches.toArray();
  const visible = braboMatchVisibility(matches, save);
  const waiting = new Set(waitingOf(save).map((p) => p.id));

  // Who moved: Brabo's division and the lead's, each across the last matchday Brabo's own match let us show.
  const own = season.tierOf[OWN];
  const watched = (home: string, away: string) => matches.some((m) => m.season === season.id && m.comp === 'league'
    && m.braboHome === (home === OWN) && m.opp === (home === OWN ? away : home) && m.watched && visible(m.id) && !waiting.has(m.id));
  const round = own === undefined ? 0 : lastMatchday(season, own, OWN, watched);
  const leadTier = headline ? clubsOf(headline).map((id) => season.tierOf[id]).find((t) => t !== undefined) : undefined;
  const awayWin = season.final ? seasonRules(save.congress, season.id).awayWin : 3;
  const tiers: number[] = [...new Set<number>([own, leadTier].flatMap((t) => t === undefined ? [] : [t]))];
  const moved: MovedGroup[] = tiers.flatMap((tier) => {
    const rows = topMoves(whoMoved(season, tier, round, awayWin, 5), OWN).map((m) => ({ id: m.id, name: clubName(m.id), from: m.from, to: m.to, words: moveWords(m), up: m.to < m.from }));
    return rows.length ? [{ tier, name: shapeOf(season).name(tier as 1), rows }] : [];
  });

  // Brabo's next match: the first day from today with an opponent.
  let next: NextMatch | undefined;
  if (save.phase === 'season') {
    for (let day = save.day; day <= seasonLength(worldOf(season)) && !next; day++) {
      const f = fixtureFor({ ...save, day }, season);
      if (!f?.opp) continue;
      const lastMatch = matches.filter((m) => m.opp === f.opp && m.watched && visible(m.id)).sort((a, b) => b.date.localeCompare(a.date) || b.day - a.day)[0];
      next = {
        home: f.home, away: f.away, names: [clubName(f.home), clubName(f.away)],
        line: nextLine(f, lastMatch && { for: lastMatch.score[0], against: lastMatch.score[1] }),
      };
    }
  }
  return { ...base, moved, next };
}
