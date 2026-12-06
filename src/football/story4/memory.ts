import type { DayKey } from '../../domain/dates';
import { ordinal } from '../habitLines';
import { legendId } from '../rivals';
import type { FbSave, StoredMatch } from '../store/tables';
import type { Result } from '../types';

export interface Meeting4 {
  id: string;
  date: DayKey;
  score: [number, number]; // Brabo first
  result: Result;
  scorers: { name: string; minute: number; ours: boolean }[];
  lateWinner?: { name: string; minute: number };
}

interface RivalMemory {
  last: Meeting4[];
  record: { w: number; d: number; l: number };
  biggest?: Meeting4;
}

export const isMemoryRival = (save: Pick<FbSave, 'rivals'>, clubId: string): boolean =>
  clubId === legendId() || Boolean(save.rivals?.some((r) => r.clubId === clubId));

/** Playing order, including double-headers. */
export const meetingOrder = (a: StoredMatch, b: StoredMatch): number =>
  a.date.localeCompare(b.date) || (a.leg ?? 1) - (b.leg ?? 1) || (a.setupAt ?? 0) - (b.setupAt ?? 0);

export function braboScore(m: StoredMatch): [number, number] {
  const [ours, theirs] = m.braboHome ? m.score : [m.score[1], m.score[0]];
  // The fold also writes rows in engine order (Brabo first). The result identifies the winning side in either format.
  const reversed = (ours > theirs && m.result === 'L') || (ours < theirs && m.result === 'W');
  return reversed ? [theirs, ours] : [ours, theirs];
}

function meetingOf(m: StoredMatch): Meeting4 {
  const score = braboScore(m);
  const goals = (m.credits ?? []).flatMap(({ kind, name, i }) => {
    const chance = m.events.chances[i];
    if (!chance || (kind !== 'goal' && kind !== 'opp-goal')) return [];
    return [{ i, name, minute: chance.minute, ours: kind === 'goal' }];
  }).sort((a, b) => a.minute - b.minute || a.i - b.i);
  const scorers = goals.map(({ name, minute, ours }) => ({ name, minute, ours }));
  const margin = score[0] - score[1];
  const winningGoal = Math.abs(margin) === 1 ? goals.findLast((g) => g.ours === (margin > 0)) : undefined;
  const laterWinningGoal = winningGoal && m.events.chances.slice(winningGoal.i + 1).some((c) =>
    !c.kept && (winningGoal.ours ? c.side === 'atk' && c.ok : c.side === 'def' && !c.ok),
  );
  const lateWinner = winningGoal && winningGoal.minute >= 85 && !laterWinningGoal
    ? { name: winningGoal.name, minute: winningGoal.minute } : undefined;
  return { id: m.id, date: m.date, score, result: m.result, scorers, ...(lateWinner && { lateWinner }) };
}

// Cup labels include "Final", "The Continental Cup, Final" and "Playoff final".
const isFinal = (m: StoredMatch): boolean => m.comp !== 'league' && /(?:^|[ ,])final\b/i.test(m.round ?? '');
const marginOf = (m: StoredMatch): number => Math.abs(m.score[0] - m.score[1]);

export function rivalMemory(matches: StoredMatch[], clubId: string): RivalMemory {
  const meetings = matches.filter((m) => m.opp === clubId && m.watched === true).sort((a, b) => meetingOrder(b, a));
  const record = { w: 0, d: 0, l: 0 };
  let biggest: StoredMatch | undefined;
  for (const m of meetings) {
    if (m.result === 'D') record.d++;
    else if (m.result === 'L') record.l++;
    else {
      record.w++;
      if (!biggest || Number(isFinal(m)) > Number(isFinal(biggest)) ||
          (isFinal(m) === isFinal(biggest) && marginOf(m) > marginOf(biggest))) biggest = m;
    }
  }
  return { last: meetings.slice(0, 5).map(meetingOf), record, ...(biggest && { biggest: meetingOf(biggest) }) };
}

export function callbackLine(mem: RivalMemory): string | undefined {
  const last = mem.last[0];
  if (!last) return undefined;
  const scorer = last.lateWinner ?? last.scorers.at(-1);
  return `Last time: ${last.score.join('–')}${scorer ? `, ${scorer.name} in the ${ordinal(scorer.minute)}` : ''}.`;
}
