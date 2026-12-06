import { addDays, type DayKey } from '../../domain/dates';
import { emptyPart4 } from '../story4/types';
import type { World } from './play';
import { reviewLeaders } from './story4';
import { OWN } from './season';
import { on3a } from './switch3a';
import type { FbSave } from './tables';

export function on4(save: Pick<FbSave, 'switch4'>, date: DayKey): boolean {
  return Boolean(save.switch4 && date >= save.switch4.on);
}

export function switchTo4(w: World, date: DayKey): void {
  if (w.save.switch4 || !on3a(w.save, date)) return;

  w.save.switch4 = { on: date };
  w.save.part4 = emptyPart4();
  // Matches from before the last night are history: the chat opens on the latest result, not a week of catch-up.
  const before = addDays(date, -1);
  w.save.part4.chatted = [...w.past, ...w.matches]
    .filter((m) => (m.home === OWN || m.away === OWN) && m.date < before).map((m) => m.id).slice(-60);
  reviewLeaders(w, date, true);
  // Owner, round 19: the first automatic captain takes the armband at once. Clearing the founding pick lets the
  // armband follow him (armbandOf); the owner can still change it for a match, as today.
  const captain = w.save.part4.captain && w.roster.get(w.save.part4.captain.id);
  if (captain) delete w.save.captain;
  w.news.push({
    id: `${date}:switch4`, date, kind: 'club', text: `The dressing room opens: the squad has a group chat now.${captain ? ` ${captain.name} wears the armband.` : ''}`,
  });
}
