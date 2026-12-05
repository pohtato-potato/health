import { db } from '../../db/db';
import { scoutTargets, type Scout } from '../scouts/scouts';
import { scoutWorld } from './fog';

export async function loadScouts() {
  const save = await db.fbSave.get('save');
  if (!save?.scouts) return null;
  const season = await db.fbSeasons.get(save.season);
  return season ? { scouts: save.scouts, world: scoutWorld(save, season.tierOf) } : null;
}

export async function setAssignment(id: Scout['id'], target: string): Promise<void> {
  await db.transaction('rw', db.fbSave, db.fbSeasons, async () => {
    const save = await db.fbSave.get('save');
    const scout = save?.scouts?.find((s) => s.id === id);
    if (!save?.scouts || !scout || scout.target === target) return;
    const season = await db.fbSeasons.get(save.season);
    if (!season || !scoutTargets(scoutWorld(save, season.tierOf)).some((choice) => choice.id === target)) return;
    await db.fbSave.update('save', { scouts: save.scouts.map((s) => s.id === id ? { ...s, target, filled: 0 } : s) });
  });
}
