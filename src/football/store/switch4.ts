import type { DayKey } from '../../domain/dates';
import { emptyPart4 } from '../story4/types';
import type { World } from './play';
import { reviewLeaders } from './story4';
import { on3a } from './switch3a';
import type { FbSave } from './tables';

export function on4(save: Pick<FbSave, 'switch4'>, date: DayKey): boolean {
  return Boolean(save.switch4 && date >= save.switch4.on);
}

export function switchTo4(w: World, date: DayKey): void {
  if (w.save.switch4 || !on3a(w.save, date)) return;

  w.save.switch4 = { on: date };
  w.save.part4 = emptyPart4();
  reviewLeaders(w, date, true);
  w.news.push({
    id: `${date}:switch4`, date, kind: 'club', text: 'The dressing room opens: the squad has a group chat now.',
  });
}
