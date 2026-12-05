import type { DayKey } from '../../domain/dates';
import { daysDone } from '../build/build';
import { PROJECTS } from '../content/projects';
import { bundleById, isOpen } from '../ground';
import { stageIn } from '../pyramid/shape';
import { projectOpen } from '../tree/projects';
import type { World } from './play';
import { OWN } from './season';
import type { FbSave } from './tables';
import { researchedOf } from './tree';

export const SWITCH_ORDER = 2;

export function on2b(save: Pick<FbSave, 'switch2b'>, date: DayKey): boolean {
  return Boolean(save.switch2b && date >= save.switch2b.on);
}

export function switchTo2b(w: World, date: DayKey): void {
  if (w.save.switch2b) return;
  w.save.switch2b = { on: date };
  w.save.builds = { queue: [] };
  const gates = {
    tier: stageIn(w.season, w.season.tierOf[OWN]),
    moved: Boolean(w.save.moved),
    done: [...w.bundles.values()].filter((bundle) => bundle.done).map((bundle) => bundle.id),
    budget: w.save.budget,
    researched: researchedOf(w.save),
  };
  let mostDays = 0;
  for (const p of PROJECTS) {
    if (p.source === 'journey') continue;
    const progress = daysDone(p, w.bundles.get(p.id));
    if (progress <= mostDays) continue;
    if (p.source === 'ground' ? !isOpen(bundleById(p.id), gates) : !projectOpen(p, gates)) continue;
    mostDays = progress;
    w.save.builds.queue = [p.id];
  }
  w.news.push({
    id: `${date}:switch2b`, date, kind: 'club',
    text: 'The Desk is closed. Staff run the club now; pick what to build next on the Ground.',
  });
}
