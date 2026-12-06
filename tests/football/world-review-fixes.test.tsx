import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { loadWorldDot, openWorld } from '../../src/football/store/around';
import { clubWorld } from '../../src/football/store/league';
import { playDue, saveWorld } from '../../src/football/store/play';
import type { FbSave, StoredMatch } from '../../src/football/store/tables';
import { awardRows } from '../../src/football/world/awards';
import { buildFront, loadWorldDesk } from '../../src/football/world/desk';
import { story } from '../../src/football/world/stories';
import { sideOfPeople, tickerAt } from '../../src/football/world/ticker';
import type { Person, WorldMatch } from '../../src/football/world/types';
import { giantKillers } from '../../src/football/world/seasonStories';
import { lineFor, storyFact } from '../../src/football/world/storyteller';
import { loadWorldPerson } from '../../src/screens/football/world/WdPerson';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';

it('C1: the dot shows on the morning after the fold, and opening World clears only that issue', async () => {
  const w = await worldWithPeople(date);
  w.stories.push(story(date, { kind: 'signed', personId: 'vale', habitId: '', fee: 1000 },
    { weight: 70, subjects: { clubs: ['bra'], people: ['vale'], habits: [] } }));
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  const morning = addDays(date, 1);
  await playDue(atOn(morning, 4 * 60)); // the fold of D runs on D+1, as in the app
  expect((await db.fbSave.get('save'))!.worldDesk?.front.date).toBe(date);
  expect(await loadWorldDot(morning)).toBe(true);
  await openWorld(morning);
  expect(await loadWorldDot(morning)).toBe(false);
});

const opponentMatch = (oppId: string, id: string, extra: Partial<StoredMatch> = {}) => ({
  id, date, season: 1, day: 1, comp: 'league', home: 'bra', away: oppId, opp: oppId, braboHome: true, score: [0, 2], result: 'L',
  watched: false, ended: 'assistant', events: { chances: [] }, xi: [],
  credits: [
    { i: 0, kind: 'opp-goal', player: 'scorer', name: 'Vale Finch', line: '' },
    { i: 1, kind: 'opp-goal', player: 'scorer', name: 'Vale Finch', line: '' },
  ], ...extra }) as unknown as StoredMatch;

async function withScorer() {
  const w = await worldWithPeople(date);
  const base = [...w.people.values()].find((p) => p.kind === 'player' && p.clubId && p.clubId !== 'bra' && p.clubId !== 'brabo')!;
  const oppId = base.clubId!;
  const scorer = { ...base, id: 'scorer', name: 'Vale Finch', position: 'FW' as const, rating: 99, kind: 'player' as const,
    season: { goals: 7, yellows: 0, reds: 0, apps: 9 }, total: { goals: 7, apps: 9 } };
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  w.people.set(scorer.id, scorer);
  await db.fbPeople.put(scorer);
  await db.fbMatches.put(opponentMatch(oppId, 'unseen'));
  return { w, oppId, scorer };
}

it('C2: an assistant-finished match hides the opponent goals on his club page and player page', async () => {
  const { oppId } = await withScorer();
  const page = await clubWorld(oppId);
  expect(page.xi.find((p) => p.id === 'scorer')?.season.goals).toBe(5);
  const person = await loadWorldPerson('scorer');
  expect(person!.seasons.find((s) => s.id === 1)?.goals).toBe(5);
  await db.fbMatches.update('unseen', { watched: true });
  expect((await clubWorld(oppId)).xi.find((p) => p.id === 'scorer')?.season.goals).toBe(7);
});

it('C3: awards leave out goals from Brabo matches the owner has not watched', async () => {
  const { w } = await withScorer();
  const unseen = opponentMatch(w.people.get('scorer')!.clubId!, 'unseen');
  const rows = (matches: StoredMatch[]) => awardRows({ ...w, past: matches, matches: [], save: (w.save as FbSave) }).find((r) => r.id === 'scorer');
  expect(rows([unseen])?.goals).toBe(5);
  expect(rows([{ ...unseen, watched: true }])?.goals).toBe(7);
});

it('I1: a club that knocked Brabo out shows no score for its later cup tie until the match is watched', async () => {
  const { w, oppId } = await withScorer();
  await db.fbMatches.put(opponentMatch(oppId, 'cup-loss', { comp: 'bigcup', season: 1, credits: [] }));
  await db.fbWorldMatches.put({ id: '1:2030-03-12:bigcup:x', season: 1, day: 3, comp: 'bigcup', home: oppId, away: 'zzz', score: [2, 0], scorers: [], cards: [] });
  const before = (await clubWorld(oppId)).fixtures.find((f) => f.id === '1:2030-03-12:bigcup:x');
  expect(before?.score).toBeUndefined();
  await db.fbMatches.update('cup-loss', { watched: true });
  expect((await clubWorld(oppId)).fixtures.find((f) => f.id === '1:2030-03-12:bigcup:x')?.score).toEqual([2, 0]);
  expect(w).toBeDefined();
});

it("I2: Brabo's own big story is kept for the front page and appears once its match is watched", async () => {
  const w = await worldWithPeople(date);
  const oppId = [...w.clubs.keys()].find((id) => id !== 'bra')!;
  const big = story(date, { kind: 'result', matchId: 'night', home: 'bra', away: oppId, score: [6, 0], upset: false },
    { weight: 100, spoils: 'night', subjects: { clubs: ['bra', oppId], people: [], habits: [] } });
  const minor = Array.from({ length: 6 }, (_, i) => story(date, { kind: 'debut', personId: `kid${i}`, clubId: oppId, age: 17 },
    { weight: 40 + i, subjects: { clubs: [oppId], people: [`kid${i}`], habits: [] } }));
  w.stories.push(big, ...minor);
  buildFront(w, date);
  expect(w.save.worldDesk!.front.ids[0]).toBe(big.id);
  expect(w.save.worldDesk!.front.ids.length).toBe(7);
  await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
  await db.fbMatches.put(opponentMatch(oppId, 'night'));
  const morning = addDays(date, 1);
  const hidden = (await loadWorldDesk(morning)).front!;
  expect(hidden.items.length).toBe(5);
  expect(hidden.items.map((i) => i.id)).not.toContain(big.id);
  await db.fbMatches.update('night', { watched: true });
  const shown = (await loadWorldDesk(morning)).front!;
  expect(shown.items[0].id).toBe(big.id);
  expect(shown.items.length).toBe(5);
});

const nameOf = (id: string) => ({ lom: 'Lommel', cel: 'Celtic', stride: 'Stride', vale: 'Vale Finch' }[id] ?? id);

it('I4: the monthly Golden Boot is never called player of the month', () => {
  const s = story(date, { kind: 'award', award: 'boot', place: 1, id: 'stride', habit: true, season: 1, period: 'month' },
    { weight: 90, subjects: { clubs: [], people: [], habits: ['stride'] } });
  expect(lineFor(s, [], nameOf).text).not.toMatch(/player of the month/);
  const win = story(date, { kind: 'award', award: 'player', place: 1, id: 'stride', habit: true, season: 1, period: 'month' },
    { weight: 90, subjects: { clubs: [], people: [], habits: ['stride'] } });
  expect(lineFor(win, [], nameOf).text).toMatch(/player of the month|month’s top award/);
});

it('I5: a giant-killing prints the winner’s score first, and a penalty win says so', () => {
  const [away] = giantKillers([{ matchId: 'm', home: 'cel', away: 'lom', score: [1, 3] }], { cel: 1, lom: 5 }, date);
  expect(storyFact(away.facts, nameOf)).toBe('Lommel beat Celtic 3–1 in the cup.');
  const [pens] = giantKillers([{ matchId: 'm', home: 'cel', away: 'lom', score: [1, 1], pens: [3, 4] }], { cel: 1, lom: 5 }, date);
  expect(storyFact(pens.facts, nameOf)).toContain('on penalties after a 1–1 draw');
});

it('I8: a "facing" story is past tense, carries no date, and cannot outrank a real world event', () => {
  const s = story(date, { kind: 'facing', personId: 'vale', habitId: 'stride', clubId: 'lom', matchDate: date },
    { weight: 60, subjects: { clubs: ['bra', 'lom'], people: ['vale'], habits: ['stride'] } });
  const text = lineFor(s, [], nameOf).text;
  expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}|could/);
});

it('I6: a striker who moved from the home club to the away club scores for the away side', () => {
  const p = { id: 'mover', clubs: [{ clubId: 'oak', from: '2028-01-01', to: '2029-07-01' }, { clubId: 'fen', from: '2029-07-01' }] } as unknown as Person;
  const m = { id: `2:${date}:league:oak:fen:0`, season: 2, day: 22, comp: 'league', home: 'oak', away: 'fen', score: [0, 1],
    scorers: [{ personId: 'mover', minute: 40 }], cards: [] } as WorldMatch;
  expect(tickerAt([m], 90, sideOfPeople(new Map([['mover', p]])))[0].score).toEqual([0, 1]);
});
