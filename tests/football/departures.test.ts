import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { ctxFor } from '../../src/football/players/attributes';
import { playersOn } from '../../src/football/players/catalogue';
import { departureNews } from '../../src/football/players/departures';
import { bringHome, canBuyBack, signFreeAgents } from '../../src/football/rotation/freeAgents';
import { kickOff } from '../../src/football/store/play';
import { playersDay } from '../../src/football/store/players';
import { buyBackPlayer } from '../../src/football/store/rotation';
import { foundClub } from '../../src/football/store/save';
import { fixture2a } from './fixture2a';

describe('former players after 28 days', () => {
  it('before 3a, signs the 11 unused Power players elsewhere and keeps the buy-back clause', async () => {
    const { date, h, roster } = fixture2a();
    setDatabase(new HealthDB('fb-departures'));
    await db.settings.put(h.settings);
    await db.days.bulkPut([...h.days.values()]);
    await db.sessions.bulkPut(h.sessions);
    await db.sets.bulkPut(h.sets);
    await foundClub(date, { shirt: 'H1', crest: 'a' });
    await db.fbSave.update('save', { switch2a: { on: date }, switch3a: { on: addDays(date, 3) }, budget: 10 });
    await db.fbPlayers.bulkPut([...roster.values()]);

    await kickOff(date);

    const players = await db.fbPlayers.toArray();
    const power = players.filter((p) => p.unit === 'Power');
    const left = power.filter((p) => p.status === 'left');
    expect(power).toHaveLength(33);
    expect(left).toHaveLength(11);
    expect(left.every((p) => p.leftOn === date && p.leftReason === 'unused' && p.freeAgent?.on === date)).toBe(true);
    expect(players.filter((p) => p.status === 'left')).toHaveLength(11);
    const names = Array.from({ length: 11 }, (_, i) => `Lift ${i + 23}`).join(', ');
    expect((await db.fbNews.toArray()).filter((n) => n.parcel === 'squad')).toEqual([
      { id: `${date}:left`, date, kind: 'club', text: `11 players left the club: ${names}.`, parcel: 'squad' },
    ]);

    const player = left[0];
    const trainedOn = addDays(date, 1);
    const session = { ...h.sessions[1], id: 'return-session', date: trainedOn, exercises: [player.ref!] };
    await db.sessions.put(session);
    await db.sets.put({ ...h.sets.find((s) => s.exerciseId === player.ref)!, id: 'return-set', sessionId: session.id, date: trainedOn });
    await kickOff(trainedOn);
    const waiting = (await db.fbPlayers.get(player.id))!;
    expect(waiting.freeAgent?.readded).toBe(true);
    const boughtOn = addDays(trainedOn, 1);
    expect(await buyBackPlayer(player.id, atOn(boughtOn, 12 * 60))).toBeNull();
    expect(await db.fbPlayers.get(player.id)).toMatchObject({
      status: 'reserve', card: waiting.card, trail: waiting.trail, goals: waiting.goals, limitBreaks: waiting.limitBreaks,
    });
    expect(await db.fbNews.get(`${boughtOn}:back:${player.id}`)).toEqual({
      id: `${boughtOn}:back:${player.id}`, date: boughtOn, kind: 'club', text: `Back from the wilderness: ${player.name}.`, parcel: 'squad',
    });
  });

  it('uses local day −27 as the inclusive cutoff and counts sick days', () => {
    const { date, h, roster } = fixture2a();
    h.days.set(date, { ...h.days.get(date)!, status: 'sick' });
    h.sets = h.sets.map((s) => {
      const age = { 'lift-1': 28, 'lift-2': 27, 'lift-3': 3 }[s.exerciseId];
      return age ? { ...s, date: addDays(date, -age) } : s;
    }).filter((s) => s.exerciseId !== 'lift-4');
    const before = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, addDays(date, 1));
    expect(before.get('ex:lift-1')?.status).toBe('squad');
    const after = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, date);
    expect(after.get('ex:lift-1')).toMatchObject({ status: 'left', leftOn: date, leftReason: 'unused' });
    for (const id of ['ex:lift-2', 'ex:lift-3', 'ex:lift-4']) expect(after.get(id)?.status).toMatch(/^(squad|reserve)$/);
    for (const unit of ['Rest', 'Fuel', 'Pace']) {
      const players = [...after.values()].filter((p) => p.unit === unit);
      expect(players.length).toBeGreaterThan(0);
      expect(players.every((p) => p.status !== 'left')).toBe(true);
    }
  });

  describe('planned exercises with no training', () => {
    const id = 'ex:lift-1';

    function signExercise() {
      const { date: signed, h } = fixture2a();
      const session = h.settings.plan!.sessions[0];
      session.exercises = session.exercises.filter((e) => e.id === 'lift-1');
      const set = h.sets.find((s) => s.exerciseId === 'lift-1')!;
      h.sets = [];
      const roster = playersDay(new Map(), h, ctxFor(h), signed, new Set(), false, undefined, signed);
      return { signed, h, roster, set };
    }

    it('keeps an exercise that signed 27 days ago', () => {
      const { signed, h, roster } = signExercise();
      const date = addDays(signed, 27);
      const after = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, signed);
      expect(after.get(id)).toMatchObject({ signed, status: 'squad' });
    });

    it('reports the departure of an exercise that signed 28 days ago', () => {
      const { signed, h, roster } = signExercise();
      const date = addDays(signed, 28);
      const after = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, signed);
      expect(after.get(id)).toMatchObject({ signed, status: 'left', leftOn: date, leftReason: 'unused' });
      expect(departureNews(roster, after, date)).toEqual([
        { id: `${date}:left`, date, kind: 'club', text: 'Lift 01 left the club.', parcel: 'squad' },
      ]);
    });

    it('brings the exercise back when it is first done after leaving', () => {
      const { signed, h, roster, set } = signExercise();
      const leftOn = addDays(signed, 28);
      const left = playersDay(roster, h, ctxFor(h), leftOn, new Set(), false, undefined, signed);
      const date = addDays(leftOn, 1);
      h.sets.push({ ...set, date, at: atOn(date, 12 * 60) });
      const after = playersDay(left, h, ctxFor(h), date, new Set(), false, undefined, signed);
      expect(after.get(id)?.status).toMatch(/^(squad|reserve)$/);
      expect(after.get(id)).toMatchObject({ signed });
      expect(departureNews(left, after, date)).toEqual([
        { id: `${date}:back:${id}`, date, kind: 'club', text: 'Back from the wilderness: Lift 01.', parcel: 'squad' },
      ]);
    });
  });

  it('counts training on an exercise’s linked refs', () => {
    const { date, h } = fixture2a();
    h.settings.plan!.sessions[0].exercises[0].progressionOf = 'lift-23';
    expect(playersOn(h, date, { unusedFrom: date }).find((p) => p.id === 'ex:lift-23')).toMatchObject({
      active: true, refs: ['lift-23', 'lift-1'],
    });
    const later = addDays(date, 21);
    expect(playersOn(h, later, { unusedFrom: date }).find((p) => p.id === 'ex:lift-23')?.active).toBe(false);
  });

  it('keeps earlier departure reasons and marks newly removed exercises inactive', () => {
    const { date, h, roster } = fixture2a();
    roster.set('ex:lift-23', { ...roster.get('ex:lift-23')!, status: 'left', leftOn: addDays(date, -4), leftReason: 'inactive' });
    h.settings.plan!.sessions[0].exercises = h.settings.plan!.sessions[0].exercises.filter((e) => e.id !== 'lift-24');
    const after = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, date);
    expect(after.get('ex:lift-23')).toMatchObject({ leftOn: addDays(date, -4), leftReason: 'inactive' });
    expect(after.get('ex:lift-24')).toMatchObject({ leftOn: date, leftReason: 'inactive' });
  });

  it('returns an unsigned player for free and refreshes buy-back eligibility each club day', () => {
    const { date, h, roster } = fixture2a();
    const left = playersDay(roster, h, ctxFor(h), date, new Set(), false, undefined, date);
    const signed = signFreeAgents(left, date, [{ id: 'ker', name: 'FC Kermis', rating: 50 }]).roster;
    const id = 'ex:lift-33';
    expect(canBuyBack(signed.get(id)!, 10, 6).ok).toBe(false);
    const trainedOn = addDays(date, 1);
    h.sets.push({ ...h.sets.find((s) => s.exerciseId === 'lift-33')!, date: trainedOn });
    const returned = playersDay(left, h, ctxFor(h), trainedOn, new Set(), false, undefined, date);
    const free = returned.get(id)!;
    expect(free.status).toMatch(/^(squad|reserve)$/);
    expect(free.freeAgent).toBeUndefined();
    expect(departureNews(left, returned, trainedOn)).toEqual([
      { id: `${trainedOn}:back:${id}`, date: trainedOn, kind: 'club', text: 'Back from the wilderness: Lift 33.', parcel: 'squad' },
    ]);
    const waiting = playersDay(signed, h, ctxFor(h), trainedOn, new Set(), false, undefined, date);
    expect(waiting.get(id)?.freeAgent?.readded).toBe(true);
    expect(bringHome(waiting.get(id)!, trainedOn).status).toBe('reserve');
    const expired = addDays(trainedOn, 28);
    const stillAway = playersDay(waiting, h, ctxFor(h), expired, new Set(), false, undefined, date).get(id)!;
    expect(stillAway.freeAgent?.readded).toBeUndefined();
    expect(canBuyBack(stillAway, 10, 6).ok).toBe(false);
    expect(departureNews(new Map([[id, free]]), new Map([[id, stillAway]]), expired)).toEqual([
      { id: `${expired}:left`, date: expired, kind: 'club', text: 'Lift 33 left the club.', parcel: 'squad' },
    ]);
  });
});
