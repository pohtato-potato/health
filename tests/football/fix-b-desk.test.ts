// Fix wave B, I3: a deal that falls through for lack of budget is recorded by the fold and survives the night's save.
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { leadTaken } from '../../src/football/desk/jobs/leads';
import { kickOff } from '../../src/football/store/play';
import { marketViewOf, relationSourceOf } from '../../src/football/store/market';
import { foundClub } from '../../src/football/store/save';

const KEY = 'c1:doku', DAY = '2026-10-12';
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-fixb-desk-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});

const deskWithDeal = () => {
  const round = { kind: 'talk' as const, talk: KEY, n: 1, round: 1, reply: 'agree' as const, pct: 100, hit: true, terms: { kind: 'loan' as const, days: 7, fee: 0.3, promise: true }, mood: 2, end: 'deal' as const };
  return {
    dice: {}, clocks: [], courses: [],
    spends: [
      { id: '2026-10-11:Rest', day: '2026-10-11', axis: 'Rest', value: 6, job: 'scout', effects: [{ kind: 'lead', club: 'c1', loan: 'doku' }] },
      { id: `${DAY}:Pace`, day: DAY, axis: 'Pace', value: 4, job: 'negotiate', effects: [round, { kind: 'deal', talk: KEY, n: 1, club: 'c1', loan: 'doku', days: 7, fee: 0.3, promise: true }] },
    ],
  } as never;
};

describe('I3: the fallen deal is kept by the night’s save', () => {
  it('after a fall-through night the saved desk records it and the target is free again', async () => {
    await db.fbSave.put({ ...(await db.fbSave.get('save'))!, desk: deskWithDeal(), budget: 0.1, switch2b: { on: addDays(DAY, 1) } });
    await kickOff(DAY);
    const save = (await db.fbSave.get('save'))!;
    const fell = save.desk!.spends.flatMap((s) => s.effects).some((e) => e.kind === 'deal-fell' && e.talk === KEY && e.n === 1);
    expect(fell).toBe(true);
    const v = { date: addDays(DAY, 3), market: marketViewOf(save, addDays(DAY, 3), undefined, relationSourceOf(save, [])), clocks: [] } as never;
    expect(leadTaken(v, KEY)).toBe(false);
  });
});
