import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { patchDay } from '../../src/db/actions';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { chanceOf, chancePercents } from '../../src/football/chance';
import type { FbPlayer } from '../../src/football/players/types';
import { membersOf } from '../../src/football/store/club';
import { kickOff, saveWorld, startWatching, tonightInput, waitingInput } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { reviewLeaders, story4Night } from '../../src/football/store/story4';
import { switchTo4 } from '../../src/football/store/switch4';
import { waitingOf } from '../../src/football/store/waiting';
import { armbandOf, pickLeaders } from '../../src/football/story4/leaders';
import { worldWithPeople } from './fixture3a';

const first = '2026-12-06';
const day = (n: number) => addDays(first, n);
const loggedDays = (...days: number[]) => new Set(days.map(day));

function player(id: string, unit: FbPlayer['unit'], overall: number, name: string, status: FbPlayer['status'] = 'squad'): FbPlayer {
  return {
    id, unit, name, overall, status, kind: unit === 'Pace' ? 'steps' : 'weigh-in', art: '',
    signed: first, on: first, best: overall, bestOn: first, card: { tier: 'bronze', step: 1 },
    versions: [], moments: [], apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
}

it('ranks the squad by logged days, then longest in-season streak, rating and name', () => {
  const players = [
    player('spaced', 'Pace', 50, 'Spaced'), player('fast', 'Pace', 90, 'Fast'),
    player('steady', 'Shape', 50, 'Steady'), player('rated', 'Shape', 90, 'Rated'),
    player('reserve', 'Fuel', 99, 'Reserve', 'reserve'),
    player('low', 'Rest', 40, 'A Rest'), player('z', 'Rest', 60, 'Z Rest'), player('a', 'Rest', 60, 'B Rest'),
  ];
  const logged = new Map([
    ['spaced', loggedDays(0, 2, 4, 6)], ['fast', loggedDays(-2, -1, 0, 1, 2, 8, 9)],
    ['steady', loggedDays(1, 2, 3)], ['rated', loggedDays(-2, -1, 0, 1, 5)],
    ['reserve', loggedDays(0, 1, 2, 3, 4, 5, 6)],
  ]);
  const picked = pickLeaders(players, logged, first, day(6));
  expect(picked).toEqual({ captain: 'spaced', leaders: { Pace: 'spaced', Shape: 'steady', Rest: 'a' } });
  expect(Object.values(picked.leaders)).toContain(picked.captain);
});

it('hands over at the season turn with news, facts and the old captain speaking first', async () => {
  const w = await worldWithPeople(first);
  const old = player('pace:steps', 'Pace', 60, 'Steps');
  const next = player('shape:weight', 'Shape', 50, 'Scales');
  w.roster.set(old.id, old).set(next.id, next);
  const newsBefore = w.news.length;
  switchTo4(w, first);
  expect(w.save.part4?.captain?.id).toBe(old.id);
  expect(w.news.slice(newsBefore).map((line) => line.id)).toEqual([`${first}:switch4`]);
  expect(w.chatEvents ?? []).toEqual([]);
  w.save.captain = old.unit;
  w.habitIndex = new Map([[old.id, loggedDays(0)], [next.id, loggedDays(0, 1, 2)]]);

  const date = day(3);
  reviewLeaders(w, date);
  story4Night(w, date, []);

  expect(w.save.part4?.captain).toEqual({ id: next.id, unit: next.unit, since: date, season: w.season.id });
  expect(w.save.captain).toBe(next.unit);
  expect(armbandOf(w.save, date)).toBe(next.unit);
  expect(w.news).toContainEqual({ id: `${date}:captain`, date, kind: 'club', text: 'Scales takes the armband from Steps.' });
  expect(w.stories).toContainEqual(expect.objectContaining({
    date, weight: 70, facts: { kind: 'captain', habitId: next.id, unit: next.unit, from: old.id },
  }));
  const thread = w.chat.find((line) => line.speaker.name === old.name)!.thread;
  expect(w.chat.filter((line) => line.thread === thread).map((line) => line.speaker.name)).toEqual(['Steps', 'Scales']);
});

it('announces the unit leaders once when the captain stays', async () => {
  const w = await worldWithPeople(first);
  const steps = player('pace:steps', 'Pace', 80, 'Steps');
  const scales = player('shape:weight', 'Shape', 60, 'Scales');
  w.roster.set(steps.id, steps).set(scales.id, scales);
  switchTo4(w, first);
  const waist = player('shape:waist', 'Shape', 50, 'Waist');
  w.roster.set(waist.id, waist);
  w.habitIndex = new Map([[steps.id, loggedDays(0, 1, 2)], [waist.id, loggedDays(1, 2)]]);

  const date = day(3);
  reviewLeaders(w, date);
  reviewLeaders(w, date);

  expect(w.save.part4?.captain).toMatchObject({ id: steps.id, since: first });
  expect(w.save.part4?.leaders).toEqual({ Pace: steps.id, Shape: waist.id });
  expect(w.news.filter((line) => line.date === date)).toEqual([
    { id: `${date}:leaders`, date, kind: 'club', text: 'The unit leaders are Steps, Waist.' },
  ]);
  expect(w.stories.filter((s) => s.kind === 'captain')).toEqual([]);
  expect(w.chatEvents ?? []).toEqual([]);
});

it('waits for Part 3a to take effect before assigning the automatic armband', async () => {
  const w = await worldWithPeople(first);
  const steps = player('pace:steps', 'Pace', 50, 'Steps');
  w.roster.set(steps.id, steps);
  w.save.switch3a = { on: day(1) };

  switchTo4(w, first);
  expect(w.save.switch4).toBeUndefined();
  expect(armbandOf(w.save, first)).toBeUndefined();

  switchTo4(w, day(1));
  expect(w.save.switch4?.on).toBe(day(1));
  expect(armbandOf(w.save, day(1))).toBe(steps.unit);
});

it('default captain shown equals used', async () => {
  const w = await worldWithPeople(first);
  const steps = player('pace:steps', 'Pace', 50, 'Steps');
  const scales = player('shape:weight', 'Shape', 60, 'Scales');
  w.roster.set(steps.id, steps).set(scales.id, scales);
  await patchDay(first, { steps: 10000 });
  w.h.days.set(first, (await db.days.get(first))!);
  switchTo4(w, first);
  const automatic = w.save.part4?.captain;
  expect(automatic?.id).toBe(steps.id);
  expect(w.save.slots).toContain('armband');
  expect(w.save.captain).toBeUndefined();
  expect(await saveWorld(w, w.save, () => true)).toBe(true);

  const preview = (await tonightInput(first))!.input;
  expect(preview.captain).toBe(automatic!.unit);
  expect(membersOf(w.save, [], w.season.tierOf[OWN], first).filter((p) => p.captain).map((p) => p.axis)).toEqual([preview.captain]);
  expect((await tonightInput(first, { ...w.save, captain: 'Power' }))!.input.captain).toBe('Power');
  const laterSwitch = { ...w.save, switch4: { on: day(1) } };
  expect(armbandOf(laterSwitch, first)).toBeUndefined();
  expect((await tonightInput(first, laterSwitch))!.input.captain).toBeUndefined();

  await kickOff(first);
  const [pending] = waitingOf(await db.fbSave.get('save'));
  const kicked = (await startWatching(pending.id))!;
  expect(kicked.input.captain).toBe(preview.captain);
  const used = (await waitingInput(kicked.id))!;
  expect(chancePercents(chanceOf(used))[0]).toBe(chancePercents(chanceOf(preview))[0]);
});

it('never makes a real signing captain or unit leader', () => {
  const players = [
    { ...player('real:neri', 'Pace', 99, 'Neri'), realId: 'neri' },
    player('pace:steps', 'Pace', 40, 'Steps'),
  ];
  const logged = new Map([['real:neri', loggedDays(0, 1, 2, 3)], ['pace:steps', loggedDays(0)]]);
  expect(pickLeaders(players, logged, first, day(3))).toEqual({ captain: 'pace:steps', leaders: { Pace: 'pace:steps' } });
  expect(pickLeaders([players[0]], logged, first, day(3))).toEqual({ captain: undefined, leaders: {} });
});

it('hands the armband to the automatic captain at the switch, replacing the founding pick (owner, round 19)', async () => {
  const w = await worldWithPeople(first);
  const steps = player('pace:steps', 'Pace', 50, 'Steps');
  w.roster.set(steps.id, steps);
  w.habitIndex = new Map([[steps.id, loggedDays(0)]]);
  w.save.captain = 'Shape';
  switchTo4(w, first);
  expect(w.save.captain).toBeUndefined();
  expect(armbandOf(w.save, first)).toBe('Pace');
  expect(w.news.at(-1)?.text).toContain('Steps wears the armband.');
  w.save.part4 = { ...w.save.part4!, captain: undefined };
  reviewLeaders(w, day(1));
  expect(w.save.captain).toBe('Pace');
});
