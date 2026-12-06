import type { DayKey } from '../../domain/dates';
import type { Roster } from '../store/players';
import type { FbNews, FbSquadRow } from '../store/tables';
import { AXES } from '../types';
import type { Unit } from './types';
import { PROMOTED_START } from './youth';

export const PLACES = 4;
const REAL_PLACES = 2;
export type YouthPlace = { youth: string; name: string; rating: number };

/** The academy display shows the youngsters currently waiting for a place. */
export function academyList(youth: FbSquadRow[], filled?: Record<Unit, YouthPlace[]>): FbSquadRow[] {
  return youth.filter((y) => y.status === 'growing' && !filled?.[y.axis].some((p) => p.youth === y.id));
}

export function placesOf(roster: Roster, youth: FbSquadRow[], date: DayKey, away: ReadonlySet<string> = new Set()): { roster: Roster; filled: Record<Unit, YouthPlace[]>; news: FbNews[] } {
  const next: Roster = new Map(roster);
  const active = [...roster.values()].filter((p) => p.status === 'squad' || p.status === 'reserve');
  const filled = {} as Record<Unit, YouthPlace[]>;
  const news: FbNews[] = [];
  for (const unit of AXES) {
    const ranked = active.filter((p) => p.unit === unit).sort((a, b) => b.overall - a.overall || a.name.localeCompare(b.name));
    const four = [];
    const reserves = [];
    let real = 0;
    for (const p of ranked) {
      if (away.has(p.id) || four.length === PLACES || (p.realId && real === REAL_PLACES)) {
        reserves.push(p);
        continue;
      }
      four.push(p);
      if (p.realId) real++;
    }
    const incoming = four.filter((p) => p.status === 'reserve');
    const outgoing = reserves.filter((p) => p.status === 'squad');
    for (let i = 0; i < incoming.length; i++) {
      const id = `${date}:four:${unit}${i ? `:${i}` : ''}`;
      const ahead = outgoing[i] ? ` ahead of ${outgoing[i].name}` : '';
      news.push({ id, date, kind: 'club', text: `${incoming[i].name} moves into the four${ahead}.`, parcel: 'squad' });
    }
    for (const p of four) if (p.status !== 'squad') next.set(p.id, { ...p, status: 'squad' });
    for (const p of reserves) if (p.status !== 'reserve') next.set(p.id, { ...p, status: 'reserve' });

    const best = four.length < PLACES ? youth.filter((y) => y.axis === unit && y.status === 'growing' && !away.has(y.id) && (!y.realId || real < REAL_PLACES))
      .sort((a, b) => b.potential - a.potential || (b.growth ?? 0) - (a.growth ?? 0) || a.name.localeCompare(b.name))[0] : undefined;
    filled[unit] = best ? [{ youth: best.id, name: best.name, rating: Math.round(PROMOTED_START[best.potential] + (best.growth ?? 0)
        + (best.loanFormUntil && best.loanFormUntil >= date ? 1 : 0)) }] : [];
  }
  return { roster: next, filled, news };
}
