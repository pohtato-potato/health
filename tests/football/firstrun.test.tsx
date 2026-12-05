import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { loadTonight } from '../../src/football/store/hooks';
import { foundClub } from '../../src/football/store/save';
import { FIRST_SHIRTS, FirstRun, STEPS } from '../../src/screens/football/FirstRun';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-first-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
});

describe('First run', () => {
  it('on an empty db, there is no save and the first run renders step 1 without throwing', async () => {
    expect(await db.fbSave.get('save')).toBeUndefined();
    expect(await loadTonight('2026-11-06')).toBeNull();
    let out = '';
    expect(() => { out = html(<FirstRun />); }).not.toThrow();
    expect(out).toContain('Arrival');
    expect(out).toContain('1 of 6');
  });

  it('every step but the shirt has Skip; the shirt needs a pick', () => {
    STEPS.forEach((name, i) => {
      const out = html(<FirstRun start={i} />);
      expect(out).toContain(name);
      if (name === 'The shirt') {
        expect(out).not.toContain('>Skip<');
        expect(out).toContain('Pick a shirt to go on.');
        expect(out.match(/role="radio"/g)).toHaveLength(FIRST_SHIRTS.length);
      } else expect(out).toContain('>Skip<');
    });
    expect(html(<FirstRun start={5} />)).toContain('Found the club');
  });

  it('finishing founds the club with a shirt from the offers', async () => {
    await foundClub('2026-11-06', { shirt: FIRST_SHIRTS[1].id, crest: 'b' });
    const s = (await db.fbSave.get('save'))!;
    expect(s.shirt).toBe('A2');
    expect(s.firstRunDone).toBe(true);
  });
});

describe('Old-self names', () => {
  it('after founding, every old-self club shows its stored name, never the placeholder', async () => {
    const { clubById } = await import('../../src/football/data/load');
    for (let day = 1; day <= 20; day++) {
      const date = `2026-10-${String(day).padStart(2, '0')}`;
      await patchDay(date, { steps: 9000, weightKg: 80, foodDone: true, sleep: { asleep: 1380, woke: 420 } });
      const at = new Date(date + 'T12:00:00').getTime();
      await db.entries.put({ id: date, date, meal: 'lunch', at, kind: 'quick', name: 'Meal', portion: '1', kcal: 2200, protein: 140 });
      if (day % 2 === 1) await db.sessions.put({ id: date, date, session: 'A', planName: 'Plan', startedAt: at, endedAt: at + 3_600_000, status: 'done', short: false, exercises: [] });
    }
    await foundClub('2026-11-06', { shirt: 'A1', crest: 'a' });
    const olds = (await db.fbClubs.toArray()).filter((c) => c.old && !c.folded);
    expect(olds).toHaveLength(1);
    for (const c of olds) {
      const stored = (await db.fbClubs.get(c.id))!.old!;
      expect(clubById(c.id).name).toBe(stored.name);
      expect(clubById(c.id).name).not.toContain('<');
    }
  });
});
