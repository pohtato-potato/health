import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { POOL } from '../../src/football/pyramid/shape';
import { emptyMaster } from '../../src/football/master/state';
import { kickOff } from '../../src/football/store/play';
import { headOf } from '../../src/football/store/waiting';
import { worldWithPeople } from './fixture3a';

const DAY = '2026-12-06';

/** Brabo's waiting match tonight, with the opponent put outside the bands (as in a friendly or an event night). */
async function setup(form?: number) {
  await worldWithPeople(DAY);
  const opp = await (async () => { await kickOff(DAY); return headOf((await db.fbSave.get('save'))!)!.prep.oppId; })();
  // Fresh world, same night, with the opponent in the pool and, in one run, a +10 form move on it.
  await worldWithPeople(DAY);
  const season = (await db.fbSeasons.toArray())[0];
  await db.fbSeasons.put({ ...season, tierOf: { ...season.tierOf, [opp]: POOL as never } });
  if (form !== undefined) {
    const save = (await db.fbSave.get('save'))!;
    await db.fbSave.put({ ...save, master: { ...emptyMaster(), chapter: 1, forms: [{ club: opp, delta: form, until: '2027-12-31' }] } });
  }
  await kickOff(DAY);
  const p = headOf((await db.fbSave.get('save'))!)!;
  return { opp: p.input.opp, xi: p.prep.oppXi, oppId: p.prep.oppId };
}

describe('a form move never reaches a Brabo match', () => {
  it('a +10 form on the opponent leaves the match inputs unchanged', async () => {
    const plain = await setup();
    const formed = await setup(10);
    expect(formed.oppId).toBe(plain.oppId);
    expect(JSON.stringify(formed.opp)).toBe(JSON.stringify(plain.opp));
    expect(JSON.stringify(formed.xi)).toBe(JSON.stringify(plain.xi));
  });
});
