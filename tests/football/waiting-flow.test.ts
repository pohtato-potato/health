// Football revamp part 1, task 7: every Brabo match waits; the assistant finishes one only when a later fixture needs it.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { armbandOf } from '../../src/football/story4/leaders';
import { playMatch } from '../../src/football/engine';
import { standings } from '../../src/football/table';
import { CONT2 } from '../../src/football/continental';
import { crownSwap } from '../../src/football/store/dev';
import { SINCE_4AM } from '../../src/football/store/dependents';
import { finishPaused, kickOff, tonightInput, waitingInput } from '../../src/football/store/play';
import { pausedInput } from '../../src/football/store/paused';
import { OWN } from '../../src/football/store/season';
import { foundClub } from '../../src/football/store/save';
import { headOf, waitingOf } from '../../src/football/store/waiting';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const FOUNDED = '2026-10-10';
let n = 0;
async function fresh(founded: string, captain?: 'Pace') {
  setDatabase(new HealthDB(`fb-waiting-flow-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub(founded, { shirt: 'H1', crest: 'a', ...(captain ? { captain } : {}) });
}
const save = async () => (await db.fbSave.get('save'))!;
const list = async () => waitingOf(await save());

describe('every Brabo match waits', () => {
  beforeEach(() => fresh(FOUNDED));

  it('(a) three league nights with a Big Cup double-header: all four wait, none is stored', async () => {
    await kickOff('2026-10-12');
    expect((await list()).map((p) => p.date)).toEqual(['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-12']);
    expect(await db.fbMatches.count()).toBe(0);
  });

  it('(b) a league night with a continental tie the same night: both wait, the league match first', async () => {
    await fresh('2026-06-01');
    const s = await save();
    const out = crownSwap((await db.fbSeasons.get(s.season))!, await db.fbClubs.toArray(), 'bay');
    await db.fbSeasons.put(out.season);
    await db.fbClubs.bulkPut(out.clubs);
    const night = addDays('2026-06-01', CONT2.phase[0] - 1);
    await kickOff(night);
    const tonight = (await list()).filter((p) => p.date === night);
    expect(tonight.map((p) => p.prep.comp)).toEqual(['league', 'continental']);
    expect((await db.fbMatches.where('date').equals(night).count())).toBe(0);
  });

  it('(c) the Big Cup opener waits until the next round needs it', async () => {
    const opener = '2026-10-12';
    await kickOff(opener);
    const tie = (await list()).find((p) => p.date === opener && p.prep.comp === 'bigcup')!;
    expect(tie.prep.round).toBe('The Big Cup, Last 128');
    expect(await db.fbMatches.count()).toBe(0);
    await kickOff('2026-10-15');
    expect((await list()).some((p) => p.id === tie.id)).toBe(true);
    await kickOff('2026-10-16');
    expect(await db.fbMatches.get(tie.id)).toMatchObject({ ended: 'assistant', watched: false });
    const s = await save();
    expect(s.day).toBe(8); // Last 64 and Last 32 are drawn on season day 7.
    expect(waitingOf(s).some((p) => p.id === tie.id)).toBe(false);
    expect(waitingOf(s).filter((p) => p.prep.comp === 'league')).toHaveLength(6);
    expect(s.notices?.some((x) => x.ids.includes(tie.id))).toBe(true);
    expect((await db.fbMatches.toArray()).filter((m) => m.comp === 'league')).toHaveLength(0);
  });

  it('(d) the table counts Brabo’s waiting matches as pending: others played, Brabo not yet', async () => {
    await kickOff('2026-10-12');
    const s = (await db.fbSeasons.get(1))!;
    const tier = s.tierOf[OWN];
    const ids = Object.keys(s.tierOf).filter((id) => s.tierOf[id] === tier);
    const rows = standings(s.results[tier], ids);
    expect(rows.find((r) => r.id === OWN)!.p).toBe(0);
    expect(rows.filter((r) => r.id !== OWN).every((r) => r.p >= 2 && r.p <= 3)).toBe(true); // Brabo’s three opponents have one game fewer
    expect(rows.filter((r) => r.id !== OWN && r.p === 3).length).toBeGreaterThan(0);
    await finishPaused({ how: 'skipped' });
    expect(standings((await db.fbSeasons.get(1))!.results[tier], ids).find((r) => r.id === OWN)!.p).toBe(1);
  });

  it('(e) two waiting: Tonight is tonight’s own fixture, not the head’s; the next fold appends it with that input', async () => {
    await kickOff('2026-10-11');
    const [head] = await list();
    const t = (await tonightInput('2026-10-12'))!;
    expect(t.input.seed).not.toBe(head.input.seed);
    expect(t.all[0].oppId).not.toBe(head.prep.oppId);
    await kickOff('2026-10-12');
    const l = await list();
    expect(l.map((p) => p.date)).toEqual(['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-12']);
    expect(l.slice(2).map((p) => [p.prep.comp, p.prep.oppId, p.input.seed])).toEqual(t.all.map((p) => [p.comp, p.oppId, p.input.seed]));
  });
});

describe('what carries between waiting matches', () => {
  beforeEach(() => fresh(FOUNDED, 'Pace'));

  it('(f) the habit part stays as set at 4 am; morale is worked out again, and the input shown is the input used', async () => {
    await kickOff('2026-10-11');
    const [first, second] = await list();
    // Nothing moved: the refresh changes nothing at all.
    const w0 = (await waitingInput(first.id))!;
    expect(w0.pre).toEqual(pausedInput(first, await save(), { watch: false }).pre);
    // A win lifts morale to High before the next kick-off: the captain's axis gets the lift, as a mod.
    await db.fbSave.put({ ...(await save()), morale: 2 });
    const t = { input: (await waitingInput(first.id))! };
    expect(t.input.values).toEqual(first.input.values);
    expect(t.input.pre.filter((m) => m.why === SINCE_4AM)).toEqual([{ axis: armbandOf(await save()), d: 1, why: SINCE_4AM, kind: 'ability' }]);
    // It is the very input the match is finished with.
    const m = (await finishPaused({ how: 'assistant' }))!;
    const expected = playMatch(t.input);
    expect(m.events.score).toEqual(expected.score);
    expect(m.events.chances.length).toBe(expected.chances.length);
    // The next one is refreshed in the list, with its 4 am values untouched, and a second refresh changes nothing.
    const [next] = await list();
    expect(next.id).toBe(second.id);
    expect(next.input.values).toEqual(second.input.values);
    const s2 = await save();
    expect(next.input.pre.filter((x) => x.why === SINCE_4AM).length).toBe(s2.morale === 2 ? 1 : 0);
    const again = (await waitingInput(next.id))!;
    expect(again.pre).toEqual(pausedInput(next, s2, { watch: false }).pre);
    expect(headOf(s2)!.id).toBe(second.id);
  });
});
