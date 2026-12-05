import { db } from '../../db/db';
import { addDays, type DayKey } from '../../domain/dates';
import { clubById, RIVAL_2 } from '../data/load';
import { closeAsFounding, foundingRecord, redrawSave } from '../pyramid/redraw';
import { stageOf } from '../pyramid/shape';
import { placeBrabo } from './redraw';
import { newSeason2, OWN } from './season';
import type { FbSave } from './tables';

/** Whether a stored save is ready for the current simulation. */
export const isWorld2Save = (save: FbSave | undefined): save is FbSave & { world: 2 } => save?.world === 2;

/** Open a World 1 backup in World 2 at the start of a clean season. */
export async function toWorld2(now: DayKey): Promise<boolean> {
  const before = await db.fbSave.get('save');
  if (!before || isWorld2Save(before)) return false;
  return db.transaction('rw', [
    db.fbSave, db.fbClubs, db.fbSeasons, db.fbMatches, db.fbBundles, db.cupRuns,
    db.settings, db.days, db.sessions, db.entries, db.measurements, db.sets, db.walk, db.routes, db.checkins,
  ], async () => {
    const save = await db.fbSave.get('save');
    if (!save || isWorld2Save(save)) return false;
    const [own, old, lastSeason, matches] = await Promise.all([
      db.fbClubs.get(OWN),
      db.fbSeasons.get(save.season),
      db.fbSeasons.orderBy('id').last(),
      db.fbMatches.where('season').equals(save.season).toArray(),
    ]);
    const base = own ?? clubById(OWN);
    const { division, clubs, placing } = await placeBrabo(now, { id: OWN, style: base.style, rating: base.rating ?? 40 });
    const next = Math.max(save.season, lastSeason?.id ?? 0) + 1;
    const existing = new Set(clubs.filter((club) => !club.folded).map((club) => club.id));
    const vs = clubs.filter((club) => club.tier === division && !club.pool && !club.folded && club.id !== OWN).map((club) => club.id);
    const moved = redrawSave(save, {
      on: now, season: next, stage: stageOf(division), exists: (id) => existing.has(id), rival: RIVAL_2,
      done: [],
      record: {
        division, vs, nights: placing.nights, short: placing.short, rate: placing.rates[division] ?? { w: 0, d: 0, l: 0, n: 0 },
        founding: foundingRecord(matches), converted: true,
      },
    }).save;

    // Keep the original season key so its stored matches still point to it.
    if (old && !old.final) await db.fbSeasons.put(closeAsFounding(old));
    const start = addDays(now, 1);
    await db.fbSeasons.put(newSeason2(next, start, clubs, undefined, undefined, { switch2b: moved.switch2b ?? { on: start } }));
    await db.fbClubs.clear();
    await db.fbClubs.bulkPut(clubs);
    await db.cupRuns.delete('current');
    // The founding archive may predate player credits and end markers. Leave those rows as stored.
    await db.fbSave.put({ ...moved, seasonOver: undefined, engine: 2, endedMigrated: true, seenSeasonEnd: Math.max(save.seenSeasonEnd ?? 0, save.season) });
    return true;
  });
}
