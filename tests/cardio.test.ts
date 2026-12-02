import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultSettings, discardSession } from '../src/db/actions';
import { exportData, restoreData } from '../src/db/backup';
import { applyBridgeDayFiles } from '../src/db/bridgeApply';
import { applyCardioSteps, deleteCardio, saveCardio } from '../src/db/cardio';
import { db, HealthDB, setDatabase, TABLES } from '../src/db/db';
import { afterLateSession, onLateSession } from '../src/db/lateHooks';
import { saveImportedWorkout } from '../src/db/pastWorkout';
import { cardioStepsOn, cardioText, fillCardio, stepsOfCardio } from '../src/domain/cardio';
import { kmFromSteps, setStride } from '../src/domain/walk';
import { workbookSheets } from '../src/export/workbook';
import { buildFullBackup } from '../src/db/fullBackup';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`cardio-${++n}`));
  await db.open();
  await db.settings.put({ ...defaultSettings(), setupDone: true });
});
afterEach(async () => {
  setStride(undefined);
  await db.delete();
});

describe('cardio maths', () => {
  it('any two of time, distance and speed fill the third', () => {
    expect(fillCardio({ minutes: 30, km: 3 }).speedKmh).toBe(6);
    expect(fillCardio({ minutes: 30, speedKmh: 6 }).km).toBe(3);
    expect(fillCardio({ km: 3, speedKmh: 6 }).minutes).toBe(30);
    expect(fillCardio({ minutes: 30, km: 3, speedKmh: 9 }).speedKmh).toBe(9);
    expect(fillCardio({ minutes: 30 })).toEqual({ minutes: 30 });
  });
  it('steps come from km with the one stride, else from minutes times speed; cycling adds none', () => {
    expect(stepsOfCardio({ kind: 'treadmill', km: 3 })).toBe(Math.round(3000 / 0.74));
    setStride(0.8);
    expect(stepsOfCardio({ kind: 'walk', km: 4 })).toBe(5000);
    expect(kmFromSteps(stepsOfCardio({ kind: 'walk', km: 4 }))).toBeCloseTo(4, 2);
    expect(stepsOfCardio({ kind: 'treadmill', minutes: 30, speedKmh: 6 })).toBe(3750);
    expect(stepsOfCardio({ kind: 'cycle', km: 10, minutes: 30 })).toBe(0);
    expect(stepsOfCardio({ kind: 'treadmill', minutes: 20 })).toBe(0);
  });
  it('a Hevy treadmill row of 0 s with a distance still counts its distance', () => {
    expect(stepsOfCardio({ kind: 'treadmill', km: 1, minutes: 0 })).toBeGreaterThan(1000);
  });
  it('sums a day and words an entry', () => {
    expect(cardioStepsOn([{ date: 'a', steps: 5 }, { date: 'a', steps: 7 }, { date: 'b', steps: 9 }], 'a')).toBe(12);
    expect(cardioText({ kind: 'treadmill', minutes: 30, km: 3, speedKmh: 6, inclinePct: 2 })).toBe('Treadmill · 30 min · 3 km · 6 km/h · 2% incline');
  });
});

describe('cardio and the steps of the day', () => {
  it('adds to a day with phone steps and comes off again', async () => {
    await db.days.put({ date: '2026-12-01', steps: 5000 });
    const a = await saveCardio({ date: '2026-12-01', kind: 'treadmill', km: 2, minutes: 20 });
    const add = Math.round(2000 / 0.74);
    expect(await db.days.get('2026-12-01')).toMatchObject({ steps: 5000 + add, cardioSteps: add });
    const b = await saveCardio({ date: '2026-12-01', kind: 'walk', km: 1 });
    expect((await db.days.get('2026-12-01'))?.cardioSteps).toBe(add + Math.round(1000 / 0.74));
    await deleteCardio(a.id);
    await deleteCardio(b.id);
    const day = await db.days.get('2026-12-01');
    expect(day?.steps).toBe(5000);
    expect(day?.cardioSteps).toBeUndefined();
  });
  it('makes a day for a date with none, and a cycle ride leaves the steps alone', async () => {
    const c = await saveCardio({ date: '2026-12-02', kind: 'treadmill', km: 1 });
    expect(await db.days.get('2026-12-02')).toMatchObject({ steps: c.steps, cardioSteps: c.steps });
    await deleteCardio(c.id);
    expect((await db.days.get('2026-12-02'))?.steps).toBeUndefined();
    await saveCardio({ date: '2026-12-03', kind: 'cycle', km: 8, minutes: 20 });
    expect(await db.days.get('2026-12-03')).toBeUndefined();
  });
  it('is idempotent', async () => {
    await saveCardio({ date: '2026-12-02', kind: 'walk', km: 1 });
    const before = await db.days.get('2026-12-02');
    await applyCardioSteps('2026-12-02');
    await applyCardioSteps('2026-12-02');
    expect(await db.days.get('2026-12-02')).toEqual(before);
  });
  it('the Health Bridge count rides under it, never over or instead', async () => {
    const day = '2026-11-24';
    const ts = (t: string) => `${day}T${t}:00+05:30`;
    const file = JSON.stringify({ schema: 1, date: day, readAt: ts('18:00'), status: { steps: 'ok', meals: 'ok', sleep: 'ok' }, steps: [{ start: ts('10:00'), end: ts('11:00'), source: 'x', count: 800 }], meals: [{ id: 'meal', at: ts('12:00'), source: 'Bevel', uuids: ['sample'], kcal: 250, nutrients: { protein_g: 15 } }], sleep: [{ uuid: 'span', start: ts('01:00'), end: ts('05:00'), source: 'Google Health', stage: 'core' }] });
    const c = await saveCardio({ date: day, kind: 'treadmill', km: 1 });
    await applyBridgeDayFiles([file], 100);
    expect((await db.days.get(day))?.steps).toBe(800 + c.steps!);
    await applyBridgeDayFiles([file], 200);
    expect((await db.days.get(day))?.steps).toBe(800 + c.steps!);
  });
  it('discarding a session takes its cardio and steps with it', async () => {
    const saved = await saveImportedWorkout({ date: '2026-12-01', session: 'G1', planName: 'x', place: 'gym', sets: [], cardio: [{ kind: 'treadmill', km: 1 }] }, Date.parse('2026-12-02T10:00:00'));
    expect((await db.days.get('2026-12-01'))?.cardioSteps).toBeGreaterThan(0);
    await discardSession(saved.session.id);
    expect(await db.cardio.count()).toBe(0);
    expect((await db.days.get('2026-12-01'))?.steps).toBeUndefined();
  });
});

describe('saving a workout for a date', () => {
  const when = Date.parse('2026-12-02T10:00:00');
  it('writes a done session, its sets (counted per exercise) and cardio, and says it was late', async () => {
    const heard: string[] = [];
    const off = onLateSession((d) => { heard.push(d); });
    const r = await saveImportedWorkout({
      date: '2026-12-01', session: 'G1', planName: 'Plan', place: 'gym', startMinutes: 17 * 60 + 35, durationMin: 93, notes: 'From Hevy', source: 'hevy',
      sets: [
        { exerciseId: 'chest-press', exercise: 'Chest press', loadKg: 40, loadUnit: 'kg', reps: 10 },
        { exerciseId: 'chest-press', exercise: 'Chest press', loadKg: 40, loadUnit: 'kg', reps: 9 },
        { exerciseId: 'dead-hang', exercise: 'Dead hang', loadKg: null, seconds: 30 },
      ],
      cardio: [{ kind: 'treadmill', km: 1, minutes: 10 }],
    }, when);
    off();
    expect(heard).toEqual(['2026-12-01']);
    expect(r.session).toMatchObject({ status: 'done', source: 'hevy', place: 'gym', notes: 'From Hevy', exercises: ['chest-press', 'dead-hang'] });
    expect((r.session.endedAt! - r.session.startedAt) / 60000).toBe(93);
    expect(r.sets.map((s) => [s.exerciseId, s.setNo, s.side])).toEqual([['chest-press', 1, 'both'], ['chest-press', 2, 'both'], ['dead-hang', 1, 'both']]);
    expect(await db.sets.where('sessionId').equals(r.session.id).count()).toBe(3);
    expect(await db.cardio.toArray()).toMatchObject([{ kind: 'treadmill', sessionId: r.session.id, source: 'hevy', speedKmh: 6 }]);
  });
  it('tells nobody for today, and a throwing listener never stops the save or the rest', async () => {
    const heard: string[] = [];
    const a = onLateSession(() => { throw new Error('boom'); });
    const b = onLateSession((d) => { heard.push(d); });
    await saveImportedWorkout({ date: '2026-12-02', session: 'H1', planName: 'x', place: 'home', sets: [] }, when);
    expect(heard).toEqual([]);
    await afterLateSession('2026-11-30');
    expect(heard).toEqual(['2026-11-30']);
    a(); b();
    expect(await db.sessions.count()).toBe(1);
  });
});

describe('backups carry cardio', () => {
  it('cardio is in TABLES, the backup, restore and the full backup', async () => {
    expect(TABLES).toContain('cardio');
    await saveCardio({ date: '2026-12-01', kind: 'treadmill', km: 2, minutes: 20, inclinePct: 1 });
    const data = await exportData();
    expect(data.tables.cardio).toHaveLength(1);
    expect((await buildFullBackup()).data.tables.cardio).toHaveLength(1);
    await db.cardio.clear();
    await restoreData(data);
    expect(await db.cardio.toArray()).toMatchObject([{ kind: 'treadmill', km: 2, inclinePct: 1 }]);
    await restoreData({ ...data, tables: { settings: data.tables.settings } });
    expect(await db.cardio.count()).toBe(0);
  });
  it('the workbook gets a Cardio sheet', async () => {
    const c = await saveCardio({ date: '2026-12-01', kind: 'walk', km: 2 });
    const d = await exportData();
    const base = { settings: d.tables.settings![0] as never, days: [], foods: [], entries: [], sessions: [], sets: [], measurements: [] };
    const sheet = workbookSheets({ ...base, cardio: [c] }).find((s) => s.name === 'Cardio');
    expect(sheet?.rows[0][0]).toBe('Date');
    expect(sheet?.rows[1].slice(0, 4)).toEqual(['2026-12-01', 'Walk', null, 2]);
    expect(workbookSheets(base).some((s) => s.name === 'Cardio')).toBe(false);
  });
});
