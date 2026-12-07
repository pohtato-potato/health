import { db } from '../../db/db';
import { OWN } from '../store/season';
import type { FbSave, StoredMatch } from '../store/tables';
import { loadWorldDivisions, type WorldDivision } from '../world/desk';
import { braboMatchVisibility } from '../world/spoilers';

/** The clubs Brabo has played: the other side of every match that has been watched. Unwatched ones do not count. */
export function playedClubs(matches: StoredMatch[], save?: FbSave | null): string[] {
  const visible = braboMatchVisibility(matches, save);
  return [...new Set(matches.filter((m) => m.watched && visible(m.id) && m.opp).map((m) => m.opp))];
}

export interface WorldClubsData {
  divisions: WorldDivision[];
  /** Club ids Brabo has played. */
  played: string[];
  /** Brabo's division: the page opens on it. */
  braboTier?: number;
}

export async function loadWorldClubs(): Promise<WorldClubsData> {
  const divisions = await loadWorldDivisions();
  const save = await db.fbSave.get('save');
  const season = save && await db.fbSeasons.get(save.season);
  return { divisions, played: playedClubs(await db.fbMatches.toArray(), save), braboTier: season?.tierOf[OWN] };
}

/** The tab a key moves to from tab `at` of `count`: arrows step and wrap, Home and End jump; any other key moves nowhere. */
export function tabAfterKey(key: string, at: number, count: number): number | undefined {
  if (count < 1) return undefined;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (at + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (at - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return undefined;
}
