import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { firstCard } from '../../src/football/players/cards';
import type { FbPlayer } from '../../src/football/players/types';
import { recallLoanOut } from '../../src/football/store/globe';
import { kickOff, playDue, saveWorld } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { agentsAt, canBuyBack } from '../../src/football/rotation/freeAgents';
import { facingNote, loanOutNight } from '../../src/football/world/former';
import * as market from '../../src/football/world/market';
import { changeClub, personFromSnapshot, xiOf } from '../../src/football/world/people';
import { story } from '../../src/football/world/stories';
import { worldWithPeople } from './fixture3a';

const day = '2026-12-06';
const next = addDays(day, 1);

function player(id: string, status: FbPlayer['status'] = 'reserve'): FbPlayer {
  return {
    id, unit: 'Pace', kind: 'steps', name: 'Steps', art: 'steps', signed: day, on: day, status,
    overall: 95, ...firstCard(95, day), apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
}

function linked(p: FbPlayer) {
  return { ...personFromSnapshot({ name: p.name, nation: 'BEL', position: 'FW', rating: 95, potential: 95 },
    `habit:${p.id}`, 'player', 'ars', day), habitId: p.id };
}

async function loanFixture() {
  const w = await worldWithPeople(day);
  w.season.tierOf[OWN] = 5;
  w.season.tierOf = { [OWN]: 5, ars: 6 };
  w.squad = [];
  const p = player('reserve');
  w.roster.set(p.id, p);
  return { w, p };
}

it('warns when a habit player is in the opposition XI', async () => {
  const w = await worldWithPeople(day);
  const p = { ...player('squats', 'left'), name: 'Squats' };
  const person = linked(p);
  w.roster.set(p.id, p);
  w.people.set(person.id, person);
  expect(facingNote(w.people.values(), 'ars', w.roster)).toBe("Brabo may face Squats tonight — he's at Arsenal now.");
  expect(facingNote(w.people.values(), 'bay', w.roster)).toBeUndefined();
});

it('writes non-spoiling facing facts from the opponent XI at setup', async () => {
  const w = await worldWithPeople(day);
  const [home, away] = w.season.fixtures[w.season.tierOf[OWN]][0].find((pair) => pair.includes(OWN))!;
  const opp = home === OWN ? away : home;
  const former = { ...player('squats', 'left'), freeAgent: { club: opp, on: day } };
  w.roster.set(former.id, former);
  const person = { ...linked(former), former: true as const };
  changeClub(person, opp, day);
  w.people.set(person.id, person);
  await saveWorld(w, w.save, () => true);
  await kickOff(day);
  expect(await db.fbStories.toArray()).toContainEqual(expect.objectContaining({
    kind: 'facing', spoils: null, facts: { kind: 'facing', personId: person.id, habitId: former.id, clubId: opp, matchDate: day },
  }));
});

it.each(['bay', null])('updates a moved former player and his buy-back clause the same night (%s)', async (destination) => {
  const w = await worldWithPeople(day);
  const former = { ...player('squats', 'left'), freeAgent: { club: 'ars', on: day, readded: true } };
  const person = { ...linked(former), former: true as const };
  w.roster.set(former.id, former);
  w.people.set(person.id, person);
  const window = vi.spyOn(market, 'windowDay').mockImplementation((people, _clubs, options) => {
    const moved = people.get(person.id)!;
    changeClub(moved, destination, options.date!);
    people.set(moved.id, moved);
    return [story(options.date!, { kind: 'transfer', personId: person.id, from: 'ars', to: destination ?? 'abroad', size: 'small', deadline: false },
      { weight: 3, subjects: { clubs: ['ars'], people: [person.id], habits: [former.id] } })];
  });
  try {
    await saveWorld(w, w.save, () => true);
    await kickOff(day);
    const stored = (await db.fbPlayers.get(former.id))!;
    expect(stored.freeAgent).toMatchObject({ club: destination });
    expect(agentsAt([stored], 'ars')).toEqual({});
    if (destination) expect(agentsAt([stored], destination)).toEqual({ Pace: former.name });
    expect(canBuyBack({ ...stored, freeAgent: { ...stored.freeAgent!, readded: true } }, 99, 6).ok).toBe(true);
  } finally {
    window.mockRestore();
  }
});

it('never sends a reserve with No loans enabled', async () => {
  const { w, p } = await loanFixture();
  w.roster.set(p.id, { ...p, noLoan: true });
  loanOutNight(w, day, { manager: true });
  expect(w.save.globe?.loanOuts ?? []).toEqual([]);
});

it('recall ends the loan that night and records games, goals and the return effect', async () => {
  const { w, p } = await loanFixture();
  loanOutNight(w, day, { manager: true });
  const stay = w.save.globe!.loanOuts![0];
  expect(stay).toMatchObject({ habitId: p.id, from: day, until: addDays(day, 6) });
  const person = w.people.get(`habit:${p.id}`)!;
  expect(xiOf(w.people.values(), stay.clubId)).toContain(person);
  person.total = { apps: 2, goals: 1 };
  await db.fbSave.put(w.save);
  await recallLoanOut(p.id, next);
  w.save = (await db.fbSave.get('save'))!;
  loanOutNight(w, next, { manager: true, afterMatches: true });
  expect(w.save.globe!.loanOuts).toEqual([]);
  expect(xiOf(w.people.values(), stay.clubId)).not.toContainEqual(expect.objectContaining({ id: person.id }));
  expect(w.stories).toContainEqual(expect.objectContaining({
    kind: 'loan-out', facts: expect.objectContaining({ habitId: p.id, apps: 2, goals: 1, brought: expect.any(String) }),
  }));
  expect((w.roster.get(p.id)?.loanFormUntil ?? '') > next).toBe(true);
});

it('returning player leaves the world XI', async () => {
  const w = await worldWithPeople(day);
  const p = { ...player('pace:steps', 'left'), freeAgent: { club: 'ars', on: day } };
  const person = linked(p);
  w.people.set(person.id, person);
  expect(xiOf(w.people.values(), 'ars')).toContain(person);
  await db.fbSave.put(w.save);
  await db.fbPlayers.put(p);
  await db.fbPeople.bulkPut([...w.people.values()]);
  await db.days.put({ date: day, steps: 9000 });
  await playDue(atOn(next, 240));
  const returned = await db.fbPlayers.get(p.id);
  expect(returned?.status).toBe('squad');
  expect(returned?.freeAgent).toBeUndefined();
  expect(xiOf(await db.fbPeople.toArray(), 'ars')).not.toContainEqual(expect.objectContaining({ id: person.id }));
  expect(await db.fbNews.get(`${day}:back:${p.id}`)).toBeDefined();
});

it('loans an academy youngster for seven days and then brings him home', async () => {
  const w = await worldWithPeople(day);
  w.season.tierOf = { [OWN]: 5, ars: 6 };
  const youth = { ...w.squad[0], axis: 'Pace' as const, growth: 30 };
  w.squad = [youth];
  loanOutNight(w, day, { manager: true });
  const stay = w.save.globe!.loanOuts![0];
  expect(stay).toMatchObject({ habitId: youth.id, clubId: 'ars', until: addDays(day, 6) });
  loanOutNight(w, addDays(day, 5), { manager: false, afterMatches: true });
  expect(w.save.globe!.loanOuts).toHaveLength(1);
  loanOutNight(w, stay.until, { manager: false, afterMatches: true });
  expect(w.save.globe!.loanOuts).toEqual([]);
  expect(w.people.get(`habit:${youth.id}`)?.clubId).toBeNull();
});
