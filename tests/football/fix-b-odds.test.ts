// Fix wave B, C2: Tonight's chance is tonight's own fixture's, worked out from the world as it is now with the waiting
// matches left unfinished; the head's chance is shown only on the waiting card, through waitingChance(id).
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { chanceOf } from '../../src/football/chance';
import { kickOff, startWatching, tonightInput, waitingInput } from '../../src/football/store/play';
import { loadChances, waitingChance } from '../../src/football/store/chance';
import { pausedInput } from '../../src/football/store/paused';
import { foundClub } from '../../src/football/store/save';
import { headOf, waitingOf } from '../../src/football/store/waiting';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
async function fresh(captain?: 'Pace') {
  setDatabase(new HealthDB(`fb-fixb-odds-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a', ...(captain ? { captain } : {}) });
}
const save = async () => (await db.fbSave.get('save'))!;

describe('C2: tonight’s chance is tonight’s own', () => {
  beforeEach(() => fresh());

  it('with one match waiting, Tonight is the next fixture’s dry run, not the head’s, and it moves with today’s logs', async () => {
    await db.fbSave.put({ ...(await save()), switch2a: { on: '2026-10-11' } });
    await kickOff('2026-10-10');
    const head = headOf(await save())!;
    expect(Number.isInteger(head.input.values.Pace)).toBe(true);
    expect(waitingOf(await save())).toHaveLength(1);
    const t = (await tonightInput('2026-10-11'))!;
    expect(t.all[0].oppId).not.toBe(head.prep.oppId);
    expect(t.input.seed).not.toBe(head.input.seed);
    const hero = (await loadChances('2026-10-11'))[0];
    expect(hero.oppId).toBe(t.all[0].oppId);
    expect(hero.oppId).not.toBe(head.prep.oppId);
    // a habit logged today moves tonight's figure and its input
    await patchDay('2026-10-11', { steps: 17000, sleep: { asleep: 600, woke: 420 } });
    const after = (await tonightInput('2026-10-11'))!;
    expect(after.input.values).not.toEqual(t.input.values);
    expect(after.input.values.Pace).not.toBe(Math.round(after.input.values.Pace));
    const shown = (await loadChances('2026-10-11'))[0].now;
    // and it is the input the next fold sets up
    await kickOff('2026-10-11');
    const next = waitingOf(await save()).find((p) => p.date === '2026-10-11')!;
    expect(next.input.seed).toBe(after.input.seed);
    expect(next.input.values).toEqual(after.input.values);
    const matchInput = (await waitingInput(next.id))!;
    expect(matchInput.values).toEqual(after.input.values);
    expect(shown).toEqual(chanceOf(matchInput));
  });

  it('the head’s chance comes from waitingChance: refreshed before kick-off, frozen after', async () => {
    await fresh('Pace');
    await kickOff('2026-10-11');
    const [first] = waitingOf(await save());
    const before = (await waitingChance(first.id))!;
    expect(before).toEqual(chanceOf((await waitingInput(first.id))!));
    await db.fbSave.put({ ...(await save()), morale: 2 });
    const refreshed = (await waitingInput(first.id))!;
    expect(refreshed.pre.some((m) => m.why === 'since 4 am')).toBe(true);
    await startWatching(first.id);
    await db.fbSave.put({ ...(await save()), morale: 0 });
    const kicked = waitingOf(await save()).find((p) => p.id === first.id)!;
    expect((await waitingInput(first.id))!).toEqual(pausedInput(kicked, await save(), { watch: false }));
    expect(await waitingChance('nope')).toBeUndefined();
  });
});
