import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addEntry, closeDay, defaultSettings, patchDay, saveMeasurement, saveMorningLog, setSteps, setTick } from '../src/db/actions';
import { db, HealthDB, setDatabase } from '../src/db/db';
import { liveNightFor, loadHealth } from '../src/football/store/gather';

/**
 * Football reads the day's logs. The redesign changed the pages, not what they save: this logs one made-up day
 * with the calls the new pages make and pins the numbers football reads, as measured on the code before it.
 */
const DAY = '2026-10-13';

beforeEach(async () => {
  setDatabase(new HealthDB('new-look-football'));
  await db.open();
  await db.settings.put({
    ...defaultSettings(),
    createdAt: Date.parse('2026-10-01'),
    targets: [{ from: '2026-10-01', targets: { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 10000, waterMl: 3000, sleepMin: 420, sessionsPerWeek: 4 } }],
    checklist: [{ id: 'vit', name: 'Vitamin', slots: ['Morning'], active: true }],
  });
});

describe('football reads the same daily numbers', () => {
  it('for a day logged through food, steps, morning log, drinks, free meal, waist and the checklist', async () => {
    const at = Date.parse(`${DAY}T13:00:00`);
    // Ten ordinary days first, so football has enough history to read each value.
    for (let d = 1; d <= 10; d++) {
      const date = `2026-10-${String(d + 2).padStart(2, '0')}`;
      await db.days.put({ date, steps: 8000 + d * 100, weightKg: 80, sleep: { asleep: 1410, woke: 420 }, ticks: { 'vit:0': at }, foodDone: true });
      await db.entries.put({ id: `h${d}`, date, meal: 'lunch', at, kind: 'quick', name: 'Plate', portion: '1', kcal: 2100, protein: 120 });
      await db.sessions.put({ id: `s${d}`, date, session: 'A', status: 'done', startedAt: at, endedAt: at } as never);
    }
    await saveMorningLog(DAY, { weightKg: 80, sleep: { asleep: 1410, woke: 420, rested: 4 }, sleepTimesEdited: true, yesterdaySteps: 9000, answers: {} }, '2026-10-12');
    await addEntry({ date: DAY, meal: 'lunch', at, kind: 'food', name: 'Plate', portion: '1', kcal: 900, protein: 90 });
    await addEntry({ date: DAY, meal: 'dinner', at, kind: 'drink', name: 'Beer', portion: '1 × 650 ml bottle', kcal: 290, protein: 0, drink: { type: 'beer', count: 1 } });
    await addEntry({ date: DAY, meal: 'dinner', at, kind: 'free', name: 'Free meal', portion: 'Big', kcal: 1000, protein: 0 });
    await setSteps(DAY, 11000, false, false, false);
    await setTick(DAY, 'vit:0', true, at);
    await saveMeasurement({ date: DAY, waistRelaxed: 34 });
    await patchDay(DAY, { foodDone: true });
    const open = liveNightFor(await loadHealth(), DAY);
    await closeDay(DAY, true);
    expect(liveNightFor(await loadHealth(), DAY)).toEqual(open);
    expect(open).toMatchInlineSnapshot(`
      {
        "flags": {},
        "values": {
          "Fuel": 16,
          "Pace": 13,
          "Power": 13,
          "Rest": 16,
          "Routine": 19,
          "Shape": 14,
        },
      }
    `);
  });
});
