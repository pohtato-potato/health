// Fix wave A, C1: a double-header's live match stays the same match at the first call and at half-time.
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { CONT } from '../../src/football/continental';
import { crownSwap } from '../../src/football/store/dev';
import { finishPaused, kickOff, recordLive } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { headOf, waitingOf } from '../../src/football/store/waiting';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-fixa-c1-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-05-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-06-01', { shirt: 'H1', crest: 'a' });
  const s = (await db.fbSave.get('save'))!;
  const out = crownSwap((await db.fbSeasons.get(s.season))!, await db.fbClubs.toArray(), 'bay');
  await db.fbSeasons.put(out.season);
  await db.fbClubs.bulkPut(out.clubs);
});

describe('C1: a double-header keeps its head', () => {
  it('recordLive at half-time leaves the league match the head, and finishing by id stores that match', async () => {
    const night = addDays('2026-06-01', CONT.phase[0] - 1);
    await kickOff(night);
    const tonight = waitingOf((await db.fbSave.get('save'))!).filter((p) => p.date === night);
    expect(tonight.map((p) => p.prep.comp)).toEqual(['league', 'continental']);
    const first = headOf((await db.fbSave.get('save'))!)!;
    const lg = tonight[0];
    await recordLive({ halfSeen: true }, lg.id);
    const after = waitingOf((await db.fbSave.get('save'))!).filter((p) => p.date === night);
    expect(after.map((p) => p.id)).toEqual(tonight.map((p) => p.id));
    expect(after[0].halfSeen).toBe(true);
    void first;
    const m = (await finishPaused({ how: 'watched', id: lg.id }))!;
    expect(m.id).toBe(lg.id);
    expect(waitingOf((await db.fbSave.get('save'))!).some((p) => p.id === lg.id)).toBe(false);
  });
  it('recordLive with no id keeps the head the head', async () => {
    const night = addDays('2026-06-01', CONT.phase[0] - 1);
    await kickOff(night);
    const before = waitingOf((await db.fbSave.get('save'))!).map((p) => p.id);
    await recordLive({ halfSeen: true });
    expect(waitingOf((await db.fbSave.get('save'))!).map((p) => p.id)).toEqual(before);
  });
});
