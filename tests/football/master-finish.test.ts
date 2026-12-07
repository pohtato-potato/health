import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { playMatch } from '../../src/football/engine';
import { bigMomentForMatch } from '../../src/football/master/moments';
import { pausedInput } from '../../src/football/store/paused';
import { finishPaused, kickOff, loadWorld } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import type { Result } from '../../src/football/types';
import type { StoredMatch } from '../../src/football/store/tables';
import { headOf } from '../../src/football/store/waiting';
import { worldWithPeople } from './fixture3a';

const DAY = '2026-12-06';
let k = 0;
const made = (result: Result, date: string, o: Partial<StoredMatch> = {}): StoredMatch => ({
  id: `p${++k}`, date, season: 1, day: 50 + k, comp: 'league', round: 'Matchday 3', home: OWN, away: 'ars', opp: 'ars', braboHome: true,
  values: {} as never, flags: {}, events: {} as never, score: [1, 0], result, watched: true, rotation: false, auto: false, ...o,
});

beforeEach(async () => { k = 0; await worldWithPeople(DAY); });

describe('big moments from a Brabo match stored later', () => {
  it('a waiting league match that completes a 10-match unbeaten run sets the moment once, when it is finished', async () => {
    await db.fbMatches.bulkPut(Array.from({ length: 9 }, (_, i) => made('W', addDays(DAY, -9 + i))));
    await kickOff(DAY);
    const save0 = (await db.fbSave.get('save'))!;
    const p = headOf(save0)!;
    expect(p.prep.comp).toBe('league');
    expect((await db.fbSave.get('save'))!.master?.bigMoment).toBeUndefined();
    // Pick a seed where Brabo do not lose, and mark the match as kicked off so the input is the one played.
    let seed = 0;
    for (; seed < 300; seed++) {
      const input = pausedInput({ ...p, input: { ...p.input, seed }, kicked: true }, save0, { watch: false });
      const [h, a] = playMatch(input).score;
      if ((p.prep.home === OWN ? h - a : a - h) >= 0) break;
    }
    await db.fbSave.put({ ...save0, waiting: [{ ...p, input: { ...p.input, seed }, kicked: true }, ...(save0.waiting ?? []).slice(1)] });
    const m = await finishPaused({ how: 'watched' });
    expect(m).toBeTruthy();
    expect(m!.result).not.toBe('L');
    expect((await db.fbSave.get('save'))!.master!.bigMoment).toMatchObject({ kind: 'run', text: 'Brabo are unbeaten in 10' });
  });
  it('fires only for the match that completes the run, never for the next one', async () => {
    const w = await loadWorld((await db.fbSave.get('save'))!, DAY);
    w.matches = []; w.past = Array.from({ length: 9 }, (_, i) => made('W', addDays(DAY, -10 + i)));
    const tenth = made('D', addDays(DAY, -1));
    expect(bigMomentForMatch(w, tenth)).toMatchObject({ kind: 'run' });
    w.past.push(tenth);
    expect(bigMomentForMatch(w, made('W', DAY))).toBeUndefined();
    // a loss ends it: not an unbeaten run
    expect(bigMomentForMatch(w, made('L', addDays(DAY, -1)))).toBeUndefined();
  });
  it('five losses in a row fire once, on the fifth; a final fires on the match itself', async () => {
    const w = await loadWorld((await db.fbSave.get('save'))!, DAY);
    w.matches = []; w.past = [made('W', addDays(DAY, -6)), ...[5, 4, 3, 2].map((b) => made('L', addDays(DAY, -b), { comp: 'bigcup' }))];
    const fifth = made('L', addDays(DAY, -1));
    expect(bigMomentForMatch(w, fifth)).toMatchObject({ kind: 'slump' });
    w.past.push(fifth);
    expect(bigMomentForMatch(w, made('L', DAY))).toBeUndefined();
    expect(bigMomentForMatch(w, made('W', DAY, { round: 'Big Cup, Final' }))).toMatchObject({ kind: 'final' });
    expect(bigMomentForMatch(w, made('W', DAY, { home: 'ars', away: OWN }))).toBeUndefined();
  });
});
