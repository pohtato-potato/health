// Matchday depth: the last league night played now waits to be watched. Tests that only need a finished match play
// the day and let the assistant finish it as the next 4 am would (not marked watched).
import type { DayKey } from '../../../src/domain/dates';
import { finishPaused, kickOff, playDue } from '../../../src/football/store/play';
import type { StoredMatch } from '../../../src/football/store/tables';

/** Matches now wait until watched (the next night no longer finishes them): finish every one with the assistant, oldest first. */
async function finishAll(): Promise<StoredMatch[]> {
  const out: StoredMatch[] = [];
  for (let m = await finishPaused({ how: 'assistant' }); m; m = await finishPaused({ how: 'assistant' })) out.push(m);
  return out;
}
export async function kickOffDone(date: DayKey): Promise<StoredMatch[]> {
  const ms = await kickOff(date);
  return [...ms, ...(await finishAll())];
}
export async function playDueDone(now?: number): Promise<StoredMatch[]> {
  const ms = await playDue(now);
  return [...ms, ...(await finishAll())];
}
