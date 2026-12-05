import 'fake-indexeddb/auto';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import type { DayKey } from '../../src/domain/dates';
import { samplePeople } from '../../src/football/data/people';
import { loadWorld, type World } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { switchTo3a } from '../../src/football/store/switch3a';
import type { Snapshot } from '../../src/football/world/people';

export const sampleSnapshot = (): Snapshot => structuredClone(samplePeople);

let n = 0;
export async function worldWithPeople(date: DayKey = '2026-12-06', snapshot: Snapshot = sampleSnapshot()): Promise<World> {
  setDatabase(new HealthDB(`fb-fixture3a-${++n}`));
  await foundClub(date, { shirt: 'H1', crest: 'a' });
  const w = await loadWorld((await db.fbSave.get('save'))!, date);
  w.save.switch2a = { on: date };
  w.save.switch2b = { on: date };
  switchTo3a(w, date, snapshot);
  return w;
}
