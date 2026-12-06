import 'fake-indexeddb/auto';import { renderToStaticMarkup as html } from 'react-dom/server';import { db } from '../../src/db/db';import { clearBigMoment } from '../../src/football/master/importPack';import { emptyMaster } from '../../src/football/master/state';import { foldNight } from '../../src/football/store/play';import { BigMomentView } from '../../src/screens/football/BigMomentCard';import { beforeEach, describe, expect, it } from 'vitest';
import { bigMomentOn } from '../../src/football/master/moments';
import type { Result } from '../../src/football/types';
import type { World } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import type { StoredMatch } from '../../src/football/store/tables';
import { story } from '../../src/football/world/stories';
import { addDays } from '../../src/domain/dates';
import { worldWithPeople } from './fixture3a';

const DAY = '2026-12-06';
let w: World;
let k = 0;
beforeEach(async () => { w = await worldWithPeople(DAY); w.matches = []; w.past = []; k = 0; });

/** A made-up Brabo match `back` days before DAY. */
const match = (result: Result, back = 0, o: Partial<StoredMatch> = {}): StoredMatch => ({
  id: `m${++k}`, date: addDays(DAY, -back), season: 1, day: 100 - back, comp: 'league', round: 'Matchday 3', home: OWN, away: 'ars', opp: 'ars', braboHome: true,
  values: {} as never, flags: {}, events: {} as never, score: [1, 0], result, watched: true, rotation: false, auto: false, ...o,
});
const series = (...results: Result[]) => { w.matches = results.map((r, i) => match(r, results.length - 1 - i)); };
const tier = () => w.season.tierOf[OWN];

describe('bigMomentOn', () => {
  it('nothing on a quiet night', () => {
    series('W', 'L', 'W');
    expect(bigMomentOn(w, DAY)).toBeUndefined();
  });
  it('title, promotion, relegation when the season closed tonight', () => {
    const t = tier();
    const row = (id: string) => ({ id }) as never;
    w.season.endedOn = DAY;
    w.season.final = { tables: { [t]: [row(OWN), row('x')] } as never, up: {}, down: {} };
    expect(bigMomentOn(w, DAY)).toMatchObject({ kind: 'title', text: 'Brabo are champions' });
    w.season.final = { tables: { [t]: [row('x'), row(OWN)] } as never, up: { [t]: [OWN] }, down: {} };
    expect(bigMomentOn(w, DAY)?.kind).toBe('promotion');
    w.season.final = { tables: { [t]: [row('x'), row(OWN)] } as never, up: {}, down: { [t]: [OWN] } };
    expect(bigMomentOn(w, DAY)?.kind).toBe('relegation');
    w.season.endedOn = '2026-12-01';
    expect(bigMomentOn(w, DAY)).toBeUndefined();
  });
  it('a final tonight', () => {
    w.matches = [match('W', 0, { comp: 'bigcup', round: 'Big Cup, Final' })];
    expect(bigMomentOn(w, DAY)?.kind).toBe('final');
  });
  it('an unbeaten run of 10 fires once', () => {
    series('L', 'W', 'D', 'W', 'W', 'D', 'W', 'W', 'D', 'W', 'W');
    expect(bigMomentOn(w, DAY)?.kind).toBe('run');
    series('L', 'W', 'D', 'W', 'W', 'D', 'W', 'W', 'D', 'W', 'W', 'W');
    expect(bigMomentOn(w, DAY)).toBeUndefined(); // the 11th match is the same run
    series('W', 'W', 'D', 'W', 'W', 'D', 'W', 'W', 'D', 'W');
    expect(bigMomentOn(w, DAY)?.kind).toBe('run'); // nothing before the run counts as a loss
    series('W', 'W', 'D', 'W', 'W', 'D', 'W', 'W', 'D');
    expect(bigMomentOn(w, DAY)).toBeUndefined();
  });
  it('a slump of 5 losses fires once', () => {
    series('W', 'L', 'L', 'L', 'L', 'L');
    expect(bigMomentOn(w, DAY)?.kind).toBe('slump');
    series('L', 'L', 'L', 'L', 'L', 'L');
    expect(bigMomentOn(w, DAY)).toBeUndefined();
  });
  it('a sacking in the top five tiers, and not below', () => {
    const [top] = [...w.clubs.keys()].filter((c) => c !== OWN && w.season.tierOf[c] <= 5);
    const low = [...w.clubs.keys()].find((c) => c !== OWN && w.season.tierOf[c] > 5)!;
    w.stories.push(story(DAY, { kind: 'sacking', clubId: low, managerId: 'm' }, { weight: 70, subjects: { clubs: [low], people: [], habits: [] } }));
    expect(bigMomentOn(w, DAY)).toBeUndefined();
    w.stories.push(story(DAY, { kind: 'sacking', clubId: top, managerId: 'm' }, { weight: 70, subjects: { clubs: [top], people: [], habits: [] } }));
    expect(bigMomentOn(w, DAY)?.kind).toBe('sacking');
    expect(bigMomentOn(w, DAY)?.text).toMatch(/^A sacking at /);
  });
  it('the first kind in order wins', () => {
    series('W', 'L', 'L', 'L', 'L', 'L');
    w.matches.push(match('L', 0, { comp: 'bigcup', round: 'Big Cup, Final' }));
    expect(bigMomentOn(w, DAY)?.kind).toBe('final');
  });
});

describe('the big-moment card', () => {
  it('shows the text and both buttons', () => {
    const out = html(<BigMomentView moment={{ kind: 'title', date: DAY, text: 'Brabo are champions' }} onSend={() => {}} onLater={() => {}} />);
    expect(out).toContain('Big moment: Brabo are champions.');
    expect(out).toContain('Send this to the storymaster.');
    expect(out).toContain('Send the backup');
    expect(out).toContain('Not now');
  });
  it('clears from the save', async () => {
    await db.fbSave.put({ ...w.save, master: { ...emptyMaster(), bigMoment: { kind: 'run', date: DAY, text: 'x' } } });
    await clearBigMoment();
    expect((await db.fbSave.get('save'))!.master!.bigMoment).toBeUndefined();
  });
});
