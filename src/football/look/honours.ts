import type { DayKey } from '../../domain/dates';
import { fmtDayMonthFrom } from '../../domain/format';
import { tierName } from '../data/load';
import type { FbSeason, StoredMatch } from '../store/tables';
import { LEGEND_REASONS } from '../store/tree';
import { clubRecord } from '../story4/eras';
import type { Era, Part4State } from '../story4/types';
import type { Tier } from '../types';

/** The honours board and the legend plaques (board 12). Read-only: every rule is `clubRecord`'s, none is restated here. */

export interface BoardLine { id: string; season: number; text: string; on: DayKey }

/** "Division Three", "Crown League": the division's name for a sentence. */
const plain = (tier: number) => (tierName(tier as Tier) ?? `Division ${tier}`).replace(/^The /, '');

/** The season a date falls in: the latest one that has started by then. */
function seasonAt(seasons: FbSeason[], date: DayKey): number {
  let best: FbSeason | undefined;
  for (const s of seasons) if (s.start <= date && (!best || s.start > best.start)) best = s;
  return best?.id ?? seasons[0]?.id ?? 1;
}

function lineOf(e: Era): string | undefined {
  const kind = e.id.split(':')[1];
  const tier = /Div (\d+)/.exec(e.name)?.[1];
  if (kind === 'title' && tier) return `${plain(Number(tier))} champions`;
  if (kind === 'promotion' && tier) return `Promoted to ${plain(Number(tier))}`;
  if (kind === 'unbeaten') { const n = /(\d+)-match/.exec(e.name)?.[1]; return n ? `${n} matches unbeaten` : undefined; }
  if (kind === 'rise') return undefined;
  return `Won the ${e.name.replace(/^The /, '').replace(/ run$/, '')}`;
}

/**
 * Club honours from watched, finished things only: division titles, promotions, cups and unbeaten runs. Newest first.
 * A run of promotions is listed as each promotion; the eras below the board still hold the whole rise.
 */
export function boardLines(seasons: FbSeason[], matches: StoredMatch[]): BoardLine[] {
  const { eras, promotions } = clubRecord(seasons, matches);
  const lines: BoardLine[] = [];
  for (const e of [...eras, ...promotions]) {
    const text = lineOf(e);
    if (text) lines.push({ id: e.id, season: seasonAt(seasons, e.to), text, on: e.to });
  }
  return lines.sort((a, b) => b.on.localeCompare(a.on) || b.season - a.season || a.id.localeCompare(b.id));
}

export interface Plaque { id: string; name: string; reason: string; date: string; num?: number; known: boolean }

const reasonOf = (why: string) => (LEGEND_REASONS as Record<string, string>)[why] ?? why;

/** Legends, newest first: the reason in words, the day, and his shirt number when he is on the habit roster. */
export function legendPlaques(honours: Part4State['honours'], roster: ReadonlyMap<string, number | undefined> = new Map()): Plaque[] {
  return [...honours].sort((a, b) => b.on.localeCompare(a.on)).map((h) => ({
    id: h.id, name: h.name, reason: reasonOf(h.why), date: fmtDayMonthFrom(h.on, h.on), num: roster.get(h.id), known: roster.has(h.id),
  }));
}
