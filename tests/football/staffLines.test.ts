import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, patchSettings } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { ALBUM } from '../../src/football/content/album';
import { loadParcel } from '../../src/football/store/around';
import { loadTonight } from '../../src/football/store/hooks';
import { finishManyPaused, finishPaused, playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { waitingOf } from '../../src/football/store/waiting';
import { staffLineFor, type StaffEvent } from '../../src/football/tree/staffLines';
import { emptyEngine, emptyUser } from '../../src/football/tree/types';

const night = '2026-11-09'; // Monday, when the museum pays its research.
const morning = addDays(night, 1);
const event = (staff: string, weight: number, vars: StaffEvent['vars'] = {}): StaffEvent => ({ staff, weight, vars });
const doctor = event('club-doctor', 2, { report: 'Knocks heal sooner.' });
const curator = event('curator', 1);

describe('staff story selection', () => {
  it('chooses the heaviest event and fills its template', () => {
    const line = staffLineFor([curator, doctor], night);
    expect(line).toMatchObject({ id: `${night}:staff:club-doctor`, date: night, kind: 'club' });
    expect(line?.text).toContain(doctor.vars.report);
    expect(staffLineFor([doctor, curator], night)).toEqual(line);
  });

  it('breaks ties in staff order and gives silent staff no line', () => {
    const silent = ['head-scout', 'youth-director', 'sleep-coach', 'loan-manager'].map((id) => event(id, 99));
    expect(staffLineFor(silent, night)).toBeUndefined();
    expect(staffLineFor([event('set-piece-coach', 3), event('kit-man', 3), ...silent], night)?.id)
      .toBe(`${night}:staff:kit-man`);
  });
});

describe('staff stories overnight', () => {
  let dbNumber = 0;
  beforeEach(async () => {
    setDatabase(new HealthDB(`fb-staff-lines-${++dbNumber}`));
    await db.open();
    await foundClub(night, { shirt: 'H1', crest: 'a' });
    await patchSettings({
      checklist: [{ id: 'med', name: 'Medicine', slots: ['Morning'], active: true, med: { kind: 'medicine' } }],
    });
    await patchDay(night, { ticks: { 'med:0': 1 } });
    await db.fbSave.update('save', {
      switch2b: { on: night },
      tree: { ...emptyEngine(), doctorXp: 13 },
      treeUser: {
        ...emptyUser(),
        researched: ['p-physioroom', 'n-museum'].map((id) => ({ id, on: night, cost: 1 })),
        opened: [{
          id: 'test-album', on: night,
          items: ALBUM[0].cards.map(({ id }) => ({ id, kind: 'album' })),
        }],
      },
    });
  });

  const stories = async () => (await db.fbNews.where('date').equals(night).toArray()).filter((line) => line.id.includes(':staff:'));
  const play = async () => {
    await playDue(atOn(morning, 4 * 60));
    const save = await db.fbSave.get('save');
    await finishManyPaused(waitingOf(save).map((p) => p.id), 'skipped');
  };

  it('publishes a single row when both the doctor and curator have news, and delivers it in the parcel', async () => {
    await play();
    const save = await db.fbSave.get('save');
    expect(save?.tree?.doctorXp).toBe(14);
    expect(save?.tree?.gains).toContainEqual(expect.objectContaining({ on: night, why: 'museum' }));
    const rows = await stories();
    expect(rows.map((line) => line.id)).toEqual([`${night}:staff:club-doctor`]);
    const parcel = await loadParcel((await loadTonight(morning))!);
    expect(parcel.tiles).toContain('club');
    expect(parcel.club).toEqual(expect.arrayContaining(rows));
    await play();
    expect(await stories()).toEqual(rows);
  });

  it('keeps a staff member on leave silent', async () => {
    await db.fbSave.update('save', { 'tree.leave': ['club-doctor'] });
    await play();
    expect((await db.fbSave.get('save'))?.tree?.doctorXp).toBe(13);
    expect((await stories()).map((line) => line.id)).toEqual([`${night}:staff:curator`]);
  });

  it('lets the groundsman outrank the doctor after a waiting home match is settled', async () => {
    const save = (await db.fbSave.get('save'))!;
    await db.fbSave.update('save', {
      'treeUser.researched': [...save.treeUser!.researched, { id: 'r-kaai42', on: night, cost: 1 }],
    });
    await playDue(atOn(morning, 4 * 60));
    const waiting = waitingOf(await db.fbSave.get('save'));
    const first = waiting[0];
    expect(first.date).toBe(night);
    expect(await stories()).toEqual([]);
    // Freeze a synthetic home fixture so the live input uses the same home modifier at settlement.
    await db.fbSave.update('save', {
      waiting: [{ ...first, kicked: true, input: { ...first.input, home: true }, prep: { ...first.prep, braboHome: true } }, ...waiting.slice(1)],
    });
    const match = (await finishPaused({ id: first.id, how: 'skipped' }))!;
    expect(match.events.chances.some((chance) => !chance.kept && chance.mods.some((mod) => mod.why === 'Groundsman'))).toBe(true);
    await finishManyPaused(waiting.slice(1).map((p) => p.id), 'skipped');
    expect((await stories()).map((line) => line.id)).toEqual([`${night}:staff:groundsman`]);
    expect((await db.fbSave.get('save'))?.pendingStaffEvents?.[night]).toBeUndefined();
  });

  it('reports when the physio clears a knock that would have lasted another match', async () => {
    await db.fbSave.update('save', {
      'tree.doctorXp': 0,
      'treeUser.researched': [{ id: 'p-physio', on: night, cost: 1 }],
    });
    await patchDay(addDays(night, -3), { steps: 8000 });
    await patchDay(addDays(night, -2), { steps: 8000 });
    await patchDay(addDays(night, -1), { ticks: { 'med:0': 1 } });
    await play();
    expect((await stories()).map((line) => line.id)).toEqual([`${night}:staff:physio`]);
  });

  it('does not report effects before the switch', async () => {
    await db.fbSave.update('save', { switch2b: { on: morning } });
    await play();
    expect((await db.fbSave.get('save'))?.tree?.doctorXp).toBe(14);
    expect(await stories()).toEqual([]);
  });
});
