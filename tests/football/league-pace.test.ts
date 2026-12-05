// A stored league pace is retired. Old match ids still retain their slots.
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { matchIdFor, paceOn } from '../../src/football/pace';
import { finishPaused, kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import type { StoredMatch } from '../../src/football/store/tables';
import { headOf } from '../../src/football/store/waiting';
const pausedMatch = async () => headOf(await db.fbSave.get('save'));

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const START = '2026-10-10';
let n = 0;
async function fresh(name: string) {
  setDatabase(new HealthDB(`fb-pace-${name}-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = -20; i < 30; i++) await patchDay(addDays(START, i), { steps: 9000 + ((i * 37) % 5) * 400, sleep: { asleep: 1380, woke: 420 } });
  await foundClub(START, { shirt: 'H1', crest: 'a' });
}
beforeEach(() => fresh('t'));
const all = async () => (await db.fbMatches.toArray()).sort((a, b) => a.id.localeCompare(b.id));
const mine = (ms: StoredMatch[], date: string) => ms.filter((m) => m.date === date && m.comp === 'league').sort((a, b) => a.day - b.day);

it('slot 0 keeps the old id; the extra matchdays get their own', () => {
  expect(matchIdFor('2026-11-20', undefined, 0)).toBe('2026-11-20:1');
  expect(matchIdFor('2026-11-20', undefined, 2)).toBe('2026-11-20:1#2');
});

describe('off by default', () => {
  it('a new save has no pace, and a day plays one league match', async () => {
    expect((await db.fbSave.get('save'))!.pace).toBeUndefined();
    await kickOff(START);
    await finishPaused({ how: 'skipped' });
    expect(mine(await all(), START)).toHaveLength(1);
    expect((await db.fbSave.get('save'))!.day).toBe(2);
  });
});

describe('retired (ledger O38)', () => {
  it('the pace is never on, whatever the save holds', () => {
    expect(paceOn({ season: 2, phase: 'season', pace: { season: 2, from: '2026-11-20' } }, '2026-11-21')).toBe(false);
  });
  it('a save with the switch on plays one league match a day', async () => {
    await db.fbSave.update('save', { pace: { season: 1, from: START } });
    await kickOff(START);
    const ms = (await all()).filter((m) => m.comp === 'league' || m.date === START);
    expect(ms.filter((m) => m.date === START && m.comp === 'league').length + (await pausedMatch() ? 1 : 0)).toBe(1);
    await kickOff(addDays(START, 1));
    const two = (await all()).filter((m) => m.date === addDays(START, 1) && m.comp === 'league').length + (await pausedMatch() ? 1 : 0);
    expect(two).toBeLessThanOrEqual(1);
  });
});
