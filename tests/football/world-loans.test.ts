import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { firstCard } from '../../src/football/players/cards';
import type { FbPlayer, Unit } from '../../src/football/players/types';
import { AXES } from '../../src/football/types';
import { xiOf } from '../../src/football/world/people';
import { endLoan, menteeOf, mentorDay, startWorldLoan, unitFor, weeklyLoanList } from '../../src/football/world/loans';
import { marketViewOf, relationSourceOf } from '../../src/football/store/market';
import { rulesFrom } from '../../src/football/store/globe';
import { kickOff } from '../../src/football/store/play';
import { activeEffects } from '../../src/football/tree/research';
import { loanRound, tapLoanRound } from '../../src/football/market/talks';
import { LOANS } from '../../src/football/content/loans';
import { emptyDesk } from '../../src/football/desk/types';
import { worldWithPeople } from './fixture3a';

const date = '2026-12-06';
const fourth = (unit: Unit) => unit === 'Pace' ? 40 : 75;

function populate(w: Awaited<ReturnType<typeof worldWithPeople>>) {
  for (const unit of AXES) {
    for (let i = 0; i < 4; i++) {
      const id = `habit:${unit}:${i}`;
      const overall = fourth(unit) + i;
      const row: FbPlayer = {
        id, unit, overall, name: id, kind: 'habit', art: '', signed: date, on: date, status: 'squad',
        ...firstCard(overall, date), apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
      };
      w.roster.set(id, row);
    }
  }
}

describe('loans from the world', () => {
  it('offers three players for the weakest unit, with an upgrade and eligible scout leads first', async () => {
    const w = await worldWithPeople(date);
    populate(w);
    const forwards = [...w.people.values()].filter((p) => p.position === 'FW' && p.clubId && p.kind === 'player');
    const [scouted, unavailable, retired, own] = forwards;
    unavailable.onLoanAt = 'brabo';
    retired.retired = 1;
    own.clubId = 'brabo';
    const ids = weeklyLoanList(w.people.values(), w.roster, { date, seed: 42, scouted: [unavailable.id, retired.id, own.id, scouted.id] });
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe(scouted.id);
    expect(ids.every((id) => unitFor(w.people.get(id)!.position!, (u) => 100 - fourth(u)) === 'Pace')).toBe(true);
    expect(ids.some((id) => w.people.get(id)!.rating > fourth('Pace'))).toBe(true);
    expect(ids).not.toEqual(expect.arrayContaining([unavailable.id]));
    expect(ids).not.toEqual(expect.arrayContaining([retired.id]));
    expect(ids).not.toEqual(expect.arrayContaining([own.id]));
  });

  it.each([7, 10])('agrees a free %i-day stay and removes the player from his club XI for the stay', async (days) => {
    const w = await worldWithPeople(date);
    populate(w);
    const player = xiOf(w.people.values(), 'ars').find((p) => p.position === 'FW')!;
    w.save.weeklyLoans = { date, ids: [player.id] };
    const rules = rulesFrom(activeEffects({ researched: days === 10 ? ['c-loanmanager'] : [], leave: [], projectsDone: [], boons: [] }));
    const market = marketViewOf(w.save, date, w.season.tierOf, relationSourceOf(w.save, []), w.people, w.roster, rules.loan.days);
    const talk = market.leads[0].key;
    const view = { date, market, clocks: [] };
    const budget = w.save.budget;
    expect(loanRound(w.save, view, talk)?.state.terms).toMatchObject({ days, fee: 0 });
    tapLoanRound(w.save, view, talk, 'agree');
    const stay = w.save.globe!.loans[0];
    expect(w.save.budget).toBe(budget);
    expect(stay).toMatchObject({ from: addDays(date, 1), until: addDays(date, days), unit: 'Pace' });
    expect(xiOf(w.people.values(), 'ars').some((p) => p.id === player.id)).toBe(true);
    startWorldLoan(w, stay, stay.from);
    expect(xiOf(w.people.values(), 'ars').some((p) => p.id === player.id)).toBe(false);
    expect(menteeOf(w.roster, 'Pace')).toBe('habit:Pace:0');
    expect(stay.world?.mentee).toBe('habit:Pace:0');
    endLoan(w, stay, addDays(stay.until, 1));
    expect(xiOf(w.people.values(), 'ars').some((p) => p.id === player.id)).toBe(true);
  });

  it.each([4, 5])('records %i done days and awards a breakthrough only at five', async (done) => {
    const w = await worldWithPeople(date);
    populate(w);
    const player = xiOf(w.people.values(), 'ars').find((p) => p.position === 'FW')!;
    const stay = {
      key: 'test', loan: player.id, club: 'ars', unit: 'Pace' as const, tier: 'gold' as const,
      from: date, until: addDays(date, 6), apps: [], goals: 0,
      world: { name: player.name, rating: player.rating, mentee: 'habit:Pace:0', done: [] },
    };
    startWorldLoan(w, stay, date);
    for (let i = 0; i < 7; i++) {
      const day = addDays(date, i);
      expect(mentorDay(w, stay, day, () => i < done)).toBe(i < done ? 1.5 : 1);
      mentorDay(w, stay, day, () => i < done);
    }
    endLoan(w, stay, addDays(date, 7));
    expect(w.stories.filter((s) => s.kind === 'loan-in')).toHaveLength(1);
    expect(w.stories.filter((s) => s.kind === 'mentor')).toHaveLength(done);
    expect(w.stories.filter((s) => s.kind === 'breakthrough')).toHaveLength(done === 5 ? 1 : 0);
    expect(w.roster.get('habit:Pace:0')?.overall).toBe(done === 5 ? 41 : 40);
  });

  it('keeps legacy scout leads before 3a', async () => {
    const w = await worldWithPeople(date);
    delete w.save.redrawn;
    const loan = LOANS[0];
    w.save.desk = { ...emptyDesk(), spends: [{
      id: 'lead', day: addDays(date, -2), axis: 'Rest', value: 6, job: 'scout', target: 'ars',
      effects: [{ kind: 'lead', club: 'ars', loan: loan.id }],
    }] };
    const market = marketViewOf(w.save, date, w.season.tierOf, relationSourceOf(w.save, []), w.people);
    expect(market.leads).toHaveLength(0);
    const legacy = marketViewOf(w.save, addDays(date, -1), w.season.tierOf, relationSourceOf(w.save, []), w.people);
    expect(legacy.leads[0]).toMatchObject({ loan: loan.id, club: 'ars' });
  });

  it('refreshes the stored shortlist every seven days from the switch', async () => {
    const w = await worldWithPeople(date);
    await db.fbSave.put(w.save);
    await db.fbPeople.bulkPut([...w.people.values()]);
    await kickOff(date);
    const first = (await db.fbSave.get('save'))!.weeklyLoans;
    expect(first?.date).toBe(date);
    expect(first?.ids).toHaveLength(3);
    await kickOff(addDays(date, 5));
    expect((await db.fbSave.get('save'))!.weeklyLoans).toEqual(first);
    await kickOff(addDays(date, 6));
    expect((await db.fbSave.get('save'))!.weeklyLoans).toMatchObject({ date: addDays(date, 7), ids: expect.any(Array) });
  }, 20_000);
});
