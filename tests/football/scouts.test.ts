import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { emptyDesk, type Spend } from '../../src/football/desk/types';
import { FACTS, SURFACE, factsOf, scoutReports, type Fact } from '../../src/football/fog/fog';
import { scoutNight, scoutTargets, seedScouts, type Scout } from '../../src/football/scouts/scouts';

const date = '2026-12-05';
const scout: Scout = { id: 's1', name: 'Mira Osei', target: 'c1', filled: 0 };
const club = (id: string, name: string, tier: number, facts: Fact[] = []) => ({ id, name, tier, facts: new Set(facts) });
const world = { ownTier: 5, clubs: [club('c2', 'Boys', 5, ['kit']), club('c1', 'Athletic', 5), club('c3', 'Rovers', 4), club('x1', 'Faraway', 0)] };

describe('nightly scouts', () => {
  it.each([[undefined, 1], [9, 1], [13, 2], [17, 2]])('fills the clock from the raw habit score %s', (score, filled) => {
    const assignment = { ...scout, target: 'div:5' };
    expect(scoutNight([assignment], world, score, date)).toEqual({ scouts: [{ ...assignment, filled }], log: [] });
  });

  it('completes a club in two nights, revealing four facts with no thin report or lead', () => {
    const first = scoutNight([scout], world, 9, date);
    const day = addDays(date, 1);
    const second = scoutNight(first.scouts, world, 9, day);
    expect(second.scouts).toEqual([scout]);
    expect(second.log).toEqual([{ day, e: { kind: 'scout', target: 'c1', reveal: { c1: ['kit', 'rating', 'style', 'weak'] }, before: 20, after: 65 } }]);
    expect(scoutNight([scout], world, 17, day)).toEqual(second);
  });

  it('completes a division in four nights and moves to its first club with facts left', () => {
    let result = { scouts: [{ ...scout, target: 'div:5' }], log: [] } as ReturnType<typeof scoutNight>;
    for (let i = 0; i < 3; i++) {
      result = scoutNight(result.scouts, world, 9, addDays(date, i));
      expect(result.log).toEqual([]);
      expect(result.scouts[0].filled).toBe(i + 1);
    }
    result = scoutNight(result.scouts, world, 9, addDays(date, 3));
    expect(result.log[0].e.reveal).toEqual({ c1: SURFACE, c2: ['rating', 'style'] });
    expect(result.scouts).toEqual([scout]);
  });

  it('follows a promoted club and then moves by name in its new division', () => {
    const first = scoutNight([scout], world, 9, date);
    const promoted = { ownTier: 5, clubs: [
      club('c3', 'Rovers', 4), club('c4', 'City', 4), club('c1', 'Athletic', 4, FACTS.slice(0, 4)), world.clubs[0],
    ] };
    const after = scoutNight(first.scouts, promoted, 9, addDays(date, 1));
    expect(after.log[0].e.reveal).toEqual({ c1: FACTS.slice(4) });
    expect(after.scouts).toEqual([{ ...scout, target: 'c4' }]);
  });

  it('moves from abroad to an unknown abroad club and idles when nothing remains', () => {
    const assignment = { ...scout, target: 'abroad', filled: 3 };
    const result = scoutNight([assignment], world, 9, date);
    expect(result.log[0].e.reveal).toEqual({ x1: SURFACE });
    expect(result.scouts).toEqual([{ ...scout, target: 'x1' }]);
    const known = { ownTier: 5, clubs: [club('x1', 'Faraway', 0, FACTS)] };
    expect(scoutNight([result.scouts[0]], known, 17, date)).toEqual({ scouts: result.scouts, log: [] });
  });

  it('lets scouts share a target without revealing the same facts twice', () => {
    const result = scoutNight([scout, { ...scout, id: 's2' }], world, 17, date);
    expect(result.log.map(({ e }) => e.reveal)).toEqual([{ c1: FACTS.slice(0, 4) }, { c1: FACTS.slice(4) }]);
    expect(world.clubs[1].facts.size).toBe(0);
  });

  it('keeps the old target list order', () => {
    expect(scoutTargets(world).map(({ id }) => id)).toEqual(['div:5', 'c1', 'c2', 'div:4', 'abroad', 'x1', 'c3']);
  });
});

it('seeds the most recent distinct Desk targets and fills gaps with the next league tier', () => {
  const spend = (target: string | undefined, i: number, job: Spend['job'] = 'scout'): Spend =>
    ({ id: String(i), day: addDays(date, i), axis: 'Pace', value: 3, job, target, effects: [] });
  const desk = { ...emptyDesk(), spends: [spend('c1', 0), spend('abroad', 1), spend('c1', 2), spend('c2', 3, 'watch'), spend(undefined, 4)] };
  expect(seedScouts({ desk }, 4)).toEqual([
    scout, { id: 's2', name: 'Tom Varga', target: 'abroad', filled: 0 },
    { id: 's3', name: 'Inés Calderón', target: 'div:4', filled: 0 },
  ]);
  expect(seedScouts({}, 6).map((s) => s.target)).toEqual(['div:6', 'div:6', 'div:6']);
});

it('counts both old Desk effects and new reports after their nights', () => {
  const { log } = scoutNight([scout], world, 13, date);
  const day = addDays(date, -1);
  const legacy: Spend = { id: 'old', day, job: 'scout', axis: 'Pace', value: 3, effects: [
    { kind: 'scout', target: 'c1', reveal: { c1: ['history'] }, before: 20, after: 25 },
  ] };
  const desk = { ...emptyDesk(), spends: [legacy] };
  const source = { met: [], desk, scoutLog: log };
  expect(scoutReports(desk, log)).toEqual([{ day, e: legacy.effects[0] }, ...log]);
  expect(factsOf(source, 'c1', date)).toEqual(new Set(['history']));
  expect(factsOf(source, 'c1', addDays(date, 1))).toEqual(new Set(['history', ...FACTS.slice(0, 4)]));
});

it('M5 seeds the open Desk clock and skips completed clocks', () => {
  const spend: Spend = { id: 'old', day: date, job: 'scout', target: 'c1', axis: 'Pace', value: 3, effects: [
    { kind: 'clock', clock: 'finished', n: 2 }, { kind: 'clock', clock: 'open', n: 1 },
  ] };
  const clock = { job: 'scout' as const, target: 'c1', name: 'Athletic', size: 2, opened: date };
  const desk = { ...emptyDesk(), spends: [spend], clocks: [{ ...clock, id: 'finished' }, { ...clock, id: 'open' }] };
  expect(seedScouts({ desk }, 4)[0]).toEqual({ ...scout, filled: 1 });
});
