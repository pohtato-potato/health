import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { creditsFor } from '../../src/football/players/credit';
import { COVER, elevenOf, FORMATIONS, squadValues } from '../../src/football/players/eleven';
import { academyList, placesOf, PLACES } from '../../src/football/players/places';
import { PROMOTED_START, youthDay } from '../../src/football/players/youth';
import { captainsOf, setPieceOf } from '../../src/football/rotation/night';
import { academyIds, membersOf, nightOptsFor, playerCtx, playersDay, squadNight } from '../../src/football/store/players';
import type { FbSave } from '../../src/football/store/tables';
import { fixture2a } from './fixture2a';

const today = { Power: 10, Fuel: 10, Pace: 10, Rest: 10, Routine: 10, Shape: 10 };

describe('four places per habit', () => {
  it('caps each unit and gives one vacancy to its best growing youngster', () => {
    const { date, h, roster, youth } = fixture2a();
    expect(new Set(h.sets.filter((s) => s.date > addDays(date, -28)).map((s) => s.exerciseId)).size).toBe(22);
    expect(PLACES).toBe(4);
    const rest = youth[0];
    const result = placesOf(roster, [...youth,
      { ...rest, id: 'less-potential', potential: 3, growth: 10 },
      { ...rest, id: 'less-growth', growth: 2 },
    ], date);
    const rows = [...result.roster.values()];
    expect(rows.filter((p) => p.unit === 'Power' && p.status === 'squad')).toHaveLength(4);
    expect(rows.filter((p) => p.unit === 'Power' && p.status === 'reserve')).toHaveLength(29);
    expect(rows.filter((p) => p.unit === 'Fuel' && p.status === 'squad')).toHaveLength(4);
    expect(rows.filter((p) => p.unit === 'Fuel' && p.status === 'reserve')).toHaveLength(1);
    expect(rows.filter((p) => p.unit === 'Rest' && p.status === 'squad')).toHaveLength(3);
    expect(result.filled.Rest).toEqual([{ youth: rest.id, name: rest.name, rating: PROMOTED_START[4] + 3 }]);
    expect(result.news).toEqual([]);
  });

  it('leaves vacancies empty and uses COVER when Rest has too few starters', () => {
    const { date, roster } = fixture2a();
    expect(placesOf(roster, [], date).filled.Rest).toEqual([]);
    const rest = [...roster.values()].filter((p) => p.unit === 'Rest');
    for (const p of rest.slice(1)) roster.delete(p.id);
    const xi = elevenOf(membersOf(placesOf(roster, [], date).roster));
    expect(xi.filter((x) => x.unit === 'Rest')).toHaveLength(1);
    expect(squadValues(xi, FORMATIONS['4-3-3']).Rest).toBeCloseTo(rest[0].overall * (1 + COVER) / 10);
    roster.delete(rest[0].id);
    expect(squadValues(elevenOf(membersOf(placesOf(roster, [], date).roster)), FORMATIONS['4-3-3']).Rest).toBeUndefined();
  });

  it('breaks ties by name and sends a parcel row for every reserve swap', () => {
    const { date, roster } = fixture2a();
    const first = placesOf(roster, [], date).roster;
    const incoming = { ...first.get('ex:lift-5')!, overall: 99 };
    first.set(incoming.id, incoming);
    first.set('ex:lift-6', { ...first.get('ex:lift-6')!, overall: 88 });
    const next = placesOf(first, [], addDays(date, 1));
    expect(next.roster.get(incoming.id)).toEqual({ ...incoming, status: 'squad' });
    expect(next.roster.get('ex:lift-3')?.status).toBe('squad');
    expect(next.roster.get('ex:lift-4')).toEqual({ ...first.get('ex:lift-4'), status: 'reserve' });
    expect(next.news).toEqual([{ id: `${addDays(date, 1)}:four:Power`, date: addDays(date, 1), kind: 'club', text: 'Lift 05 moves into the four ahead of Lift 04.', parcel: 'squad' }]);

    first.set('ex:lift-6', { ...first.get('ex:lift-6')!, overall: 98 });
    const swaps = placesOf(first, [], addDays(date, 1)).news;
    expect(new Set(swaps.map((n) => n.id)).size).toBe(2);
    expect(swaps.map(({ text, parcel }) => [text, parcel])).toEqual([
      ['Lift 05 moves into the four ahead of Lift 03.', 'squad'],
      ['Lift 06 moves into the four ahead of Lift 04.', 'squad'],
    ]);
  });

  it('excludes youth from explicit and automatic captain and set-piece picks', () => {
    const xi = [
      { player: 'youth:one', unit: 'Power', place: 'Striker', name: 'Youngster', rating: 90 },
      { player: 'senior', unit: 'Power', place: 'Striker', name: 'Senior', rating: 60 },
    ] as const;
    const sheet = { captains: { Power: 'youth:one' }, setPiece: 'youth:one' };
    expect(captainsOf([...xi], sheet, (id) => id === 'senior' ? 2 : 10, () => true)).toEqual({ Power: 'senior' });
    expect(setPieceOf([...xi], sheet, () => true)).toBe('senior');
    expect(setPieceOf([xi[0]], undefined, () => true)).toBeUndefined();
  });

  it('M3 announces a reserve filling the place of a player who left', () => {
    const { date, roster } = fixture2a();
    const first = placesOf(roster, [], date).roster;
    first.set('ex:lift-4', { ...first.get('ex:lift-4')!, status: 'left' });
    const next = placesOf(first, [], addDays(date, 1));
    expect(next.roster.get('ex:lift-5')?.status).toBe('squad');
    expect(next.news).toMatchObject([{ text: 'Lift 05 moves into the four.', parcel: 'squad' }]);
  });

  it('credits a youngster for open play and skips him when crediting the set-piece taker', () => {
    const [power] = elevenOf([{ id: 'youth:one', unit: 'Power', name: 'Youngster', rating: 63.25, youth: true }]);
    const chance = { minute: 20, ok: true, mods: [], values: today, reach: 1, pct: 50, land: [0, 0] as [number, number], glDist: null, side: 'atk' as const };
    const events = { seed: 1, score: [2, 0] as [number, number], xg: [1, 0] as [number, number], moments: [], chances: [
      { ...chance, type: 'Set piece' }, { ...chance, minute: 50, type: 'Long shot' },
    ] };
    expect(creditsFor(events, [power], 'Rivals')).toMatchObject([{ i: 1, player: 'youth:one' }]);
    expect(power.rating).toBe(63.25);
  });

  it('applies the cap and sends a youngster into the lineup from switch day, including on the bench', () => {
    const { date, h, roster, youth } = fixture2a();
    const save = { switch2a: { on: date }, slots: [] } as unknown as FbSave;
    const ctx = playerCtx(h, save, youth);
    const before = addDays(date, -1);
    const oldRoster = playersDay(roster, h, ctx, before, academyIds(youth), false, undefined, date, youth);
    expect([...oldRoster.values()].some((p) => p.status === 'reserve')).toBe(false);
    const old = nightOptsFor(save, oldRoster, h, before, undefined, today, undefined, undefined, youth);
    expect(membersOf(oldRoster, old.opts.places).some((p) => p.youth)).toBe(false);
    const next = playersDay(roster, h, ctx, date, academyIds(youth), false, undefined, date, youth);
    expect([...next.values()].filter((p) => p.unit === 'Power' && p.status === 'reserve')).toHaveLength(18);
    const opts = nightOptsFor(save, next, h, date, undefined, today, undefined, undefined, youth).opts;
    const members = membersOf(next, opts.places);
    const id = `youth:${youth[0].id}`;
    expect(members.find((p) => p.id === id)).toMatchObject({ youth: true, rating: PROMOTED_START[4] + 3 });
    const match = squadNight(next, today, false, { ...opts, sheet: { picks: { Rest: [id] } } });
    expect(match.xi.filter((p) => p.player === id)).toHaveLength(1);
    const sick = squadNight(next, today, true, opts);
    expect(sick.xi.every((p) => next.get(p.player)?.status !== 'reserve')).toBe(true);
    expect([...match.xi, ...sick.xi].some((p) => p.player === id)).toBe(true);
  });

  it('uses only the senior identity on the night of promotion, and drops youth cover when overtaken', () => {
    const { date, h, roster, youth } = fixture2a();
    const link = { kind: 'habit', id: 'read' } as const;
    const id = 'habit:read';
    const growing = { ...youth[2], link, growth: 12, sessions: Array.from({ length: 11 }, (_, i) => addDays(date, -i - 1)) };
    h.days.get(date)!.ticks = { 'read:0': 1 };
    roster.set(id, { ...roster.get(id)!, status: 'academy' });
    const before = placesOf(roster, [growing], date);
    expect(before.filled.Routine).toHaveLength(1);
    expect(academyList([growing], before.filled)).toEqual([]);
    const promoted = youthDay(h, growing, date, undefined);
    expect(promoted.status).toBe('promoted');
    const next = playersDay(roster, h, playerCtx(h, {}, [promoted]), date, academyIds([promoted]), false, undefined, date, [promoted]);
    const after = placesOf(next, [promoted], date);
    expect(after.filled.Routine).toEqual([]);
    expect(after.roster.get(id)?.status).toBe('squad');
    const night = squadNight(after.roster, today, false, { places: after.filled, sheet: { picks: { Routine: [id] } } });
    expect(night.xi.filter((x) => x.player === id)).toHaveLength(1);
    expect(night.xi.some((x) => x.player === `youth:${growing.id}`)).toBe(false);
    const senior = after.roster.get(id)!;
    after.roster.set('habit:extra', { ...senior, id: 'habit:extra' });
    const overtaken = placesOf(after.roster, [growing], date);
    expect(overtaken.filled.Routine).toEqual([]);
    expect(academyList([growing], overtaken.filled)).toEqual([growing]);
  });
});
