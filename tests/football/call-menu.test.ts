import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { finishMatch, nextChance, offerAt, pctOf, playMatch, startMatch, subSeed, type MatchInput, type MatchState } from '../../src/football/engine';
import { weakSide } from '../../src/football/matchday';
import { rng } from '../../src/football/rng';
import { pausedInput } from '../../src/football/store/paused';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { headOf } from '../../src/football/store/waiting';
import { allAxes, type CallPick } from '../../src/football/types';

const input: MatchInput = {
  seed: 42, values: allAxes(12), home: true, stack: 0, abilities: [], bench: [], pre: [], conds: [], calls: [],
  opp: { id: 'tst', rating: 50, reach: 0.65, shrinks: {}, presses: {}, abilities: [] },
};
const menu = (tactic: 'press' | 'hold' | 'counter'): NonNullable<MatchInput['callMenu']> => ({ first: tactic, second: tactic, edge: false, oppPresses: false });
const run = (st: MatchState) => { while (nextChance(st)) { /* to the next stop or full time */ } return st; };

describe('the tactic call menu', () => {
  it('replays the pre-switch frozen-call match byte for byte, even when watched after the switch', async () => {
    setDatabase(new HealthDB('fb-call-menu-legacy'));
    await db.open();
    await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
    await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
    await db.fbSave.update('save', { switch3a: { on: '2026-11-07' } });
    await kickOff('2026-11-06');
    const save = (await db.fbSave.get('save'))!;
    const waiting = headOf(save)!;
    // The seed and opening pick from frozen-call.test.tsx, plus a choice for any later calls.
    const p = { ...waiting, input: { ...waiting.input, seed: 10 }, picks: ['take', 'keep', 'shoot'] as CallPick[] };
    const legacy = playMatch(pausedInput(p, { ...save, switch2b: undefined }, { watch: false }));
    expect(createHash('sha256').update(JSON.stringify(legacy)).digest('hex')).toBe('fc17b2d2b9eefc1ab6af550476a30b32f72d53a479fb341c9384a63be15be304');
    const switched = { ...save, switch2b: { on: '2026-11-07' } };
    const resumed = pausedInput(p, switched, { watch: true, halfSeen: true });
    expect(resumed.callMenu).toBeUndefined();
    expect(JSON.stringify(finishMatch(run(startMatch(resumed))))).toBe(JSON.stringify(legacy));

    const onMatchDay = { ...switched, switch2b: { on: p.date }, tactics: { [p.date]: 'press' as const }, plans: { [p.date]: { width: weakSide(p.prep.oppId) } } };
    const league = { ...p, style: 'press', scouted: true, half2: 'counter' as const };
    expect(pausedInput(league, onMatchDay, { watch: true }).callMenu).toEqual({ first: 'press', second: 'counter', edge: true, oppPresses: true });
    expect(pausedInput(league, onMatchDay, { watch: true, half2: 'hold' }).callMenu?.second).toBe('hold');
    expect(pausedInput({ ...league, prep: { ...league.prep, comp: 'friendly' } }, onMatchDay, { watch: true }).callMenu).toBeUndefined();
  });

  it('sizes Win it high and Break on their own kind and adds the plan edge', () => {
    const old = run(startMatch({ ...input, watch: true, halfSeen: true }));
    const slot = old.i;
    const take = offerAt(old, slot).options[0];
    const high = { ...input, callMenu: menu('press'), calls: ['high'] as CallPick[] };
    const ev = playMatch(high).chances[slot];
    expect(ev).toMatchObject({ type: take.type, pct: Math.min(95, take.pct + 4) });
    const u = rng(subSeed(input.seed, slot, 'u'))();
    expect(ev.ok).toBe(u < ev.pct / 100);
    expect(offerAt(startMatch({ ...high, callMenu: { ...menu('press'), edge: true } }), slot).options[0]).toMatchObject({ pick: 'high', pct: Math.min(95, take.pct + 9) });

    const counter = { ...input, callMenu: { ...menu('counter'), oppPresses: true }, calls: ['break'] as CallPick[] };
    const shot = playMatch(counter).chances[slot];
    const pct = Math.round(Math.min(0.95, pctOf(shot.values, 'atk', shot.reach) + 0.03 + 0.04) * 100);
    expect(shot).toMatchObject({ type: 'Counter-attack', pct, ok: u < pct / 100 });
    const edge = playMatch({ ...counter, callMenu: { ...counter.callMenu, edge: true } }).chances[slot];
    expect(edge.pct).toBe(Math.min(95, shot.pct + 5));
  });

  it('uses the half-time tactic and offers Take it on for hold on the last own attack', () => {
    const st = startMatch({ ...input, callMenu: { ...menu('press'), second: 'hold' } });
    st.order = ['atk', 'atk', 'def'];
    st.minutes = [45, 46, 90];
    expect(offerAt(st, 0).options.map((o) => o.pick)).toEqual(['high', 'shoot', 'keep']);
    expect(offerAt(st, 1).options.map((o) => o.pick)).toEqual(['take', 'shoot', 'keep']);
  });

  it('offers Take it on when both remaining attacks are needed for calls', () => {
    const m = { ...input, seed: 3, callMenu: menu('hold'), watch: true, halfSeen: true };
    const st = run(startMatch(m));
    if (st.stop?.kind !== 'call') return expect.unreachable('Expected the first of two calls');
    expect(st.stop.offer).toMatchObject({ n: 1, of: 2 });
    expect(st.order.slice(st.i).filter((side) => side === 'atk')).toHaveLength(2);
    const pick = st.stop.offer.options[0].pick;
    expect.soft(pick).toBe('take');
    const finished = playMatch({ ...m, watch: false, calls: [pick] });
    expect(finished.calls).toHaveLength(2);
  });

  it.each([
    ['press', 42, 'high'], ['counter', 42, 'break'], ['hold', undefined, 'work'], ['hold', 3, 'take'],
  ] as const)('uses the shown percent for %s with seed %s and third option %s', (tactic, seed, third) => {
    const setup = { ...input, callMenu: menu(tactic), watch: true, halfSeen: true };
    const before = seed !== undefined
      ? run(startMatch({ ...setup, seed }))
      : Array.from({ length: 20 }, (_, n) => run(startMatch({ ...setup, seed: n }))).find((s) =>
        s.stop?.kind === 'call' && s.order.slice(s.i).filter((side) => side === 'atk').length > s.callN);
    if (before?.stop?.kind !== 'call') return expect.unreachable('Expected a call');
    const m = before.m;
    expect.soft(before.stop.offer.options.map((o) => o.pick)).toEqual([third, 'shoot', 'keep']);
    for (const option of before.stop.offer.options) {
      const replay = startMatch({ ...m, calls: [option.pick] });
      while (replay.i < before.i) nextChance(replay);
      const first = nextChance(replay)!;
      if (option.pick === 'keep') {
        expect(first).toMatchObject({ kept: true, ok: false, pct: 0 });
        const defenceRemains = replay.order.slice(replay.i).includes('def');
        expect(replay.made[0].odds.keep ?? 0).toBe(option.pct);
        expect(option.pct).toBe(defenceRemains ? 15 : 0);
        continue;
      }
      const threshold = option.pct / 100;
      expect.soft(option.pctF).toBe(threshold);
      let shot = first;
      if (option.pick === 'work') {
        expect(first).toMatchObject({ kept: true, ok: false });
        expect.soft(replay.workPctF).toBe(threshold);
        while (replay.order[replay.i] === 'def') nextChance(replay);
        shot = nextChance(replay)!;
      }
      expect(shot).toMatchObject({ pct: option.pct, ok: rng(subSeed(m.seed, replay.i - 1, 'u'))() < threshold });
      expect.soft(replay.xg[0]).toBe(before.xg[0] + threshold);
    }
  });

  it('the assistant compares scoring options only and gives ties to the third option', () => {
    const m = { ...input, parity: 1 as const, values: allAxes(1), typical: allAxes(20), callMenu: menu('press') };
    const st = startMatch(m);
    const slot = st.order.indexOf('atk');
    const { options: [third, shoot, keep], best } = offerAt(st, slot);
    expect(keep.pct).toBeGreaterThan(Math.max(third.pct, shoot.pct));
    expect(best).toBe(third.pct >= shoot.pct ? third.pick : 'shoot');
    for (const call of playMatch(m).calls!) {
      expect(call.by).toBe('assistant');
      expect(call.pick).toBe(call.odds.third! >= call.odds.shoot ? 'high' : 'shoot');
    }
    const strong = startMatch({ ...m, values: allAxes(20), typical: allAxes(1) });
    const tied = offerAt(strong, strong.order.indexOf('atk'));
    expect(tied.options.map((o) => o.pct).slice(0, 2)).toEqual([95, 95]);
    expect(tied.best).toBe('high');
  });

  it('Work it passes the slot and reuses the exact odds on the next own attack across 1,000 seeds', () => {
    let count = 0, goals = 0, expected = 0, checkedSizing = false;
    for (let n = 0; count < 1000; n++) {
      const m = { ...input, seed: n * 7919 + 11, callMenu: { ...menu('hold'), edge: true }, watch: true, halfSeen: true };
      const st = run(startMatch(m));
      if (st.stop?.kind !== 'call') continue;
      const [work] = st.stop.offer.options;
      if (work.pick !== 'work') continue;
      const replay = run(startMatch({ ...m, calls: ['work'] }));
      const shotSlot = st.order.indexOf('atk', st.i + 1);
      expect(replay.chances[st.i]).toMatchObject({ kept: true, ok: false, pct: 0 });
      expect(replay.chances.slice(st.i + 1, shotSlot).every((c) => c.mods.every((mod) => mod.kind !== 'call'))).toBe(true);
      const shot = replay.chances[shotSlot];
      expect(shot).toMatchObject({ type: 'Through ball', pct: work.pct });
      expect(shot.ok).toBe(rng(subSeed(m.seed, shotSlot, 'u'))() < work.pctF!);
      expect(replay.made[0]).toMatchObject({ third: 'work', odds: { third: work.pct } });
      if (!checkedSizing) {
        const take = offerAt({ ...st, m: { ...m, callMenu: undefined } }, st.i).options[0];
        if (take.type === 'Through ball') {
          const legacy = playMatch({ ...m, callMenu: undefined, watch: false, calls: ['take'] }).chances[st.i];
          expect(work.pct).toBe(Math.round(Math.min(0.95, pctOf(legacy.values, 'atk', legacy.reach) + 0.08 + 0.05) * 100));
          checkedSizing = true;
        }
      }
      count++;
      goals += Number(shot.ok);
      expected += work.pct / 100;
    }
    expect(checkedSizing).toBe(true);
    expect(Math.abs(goals - expected) / count).toBeLessThan(0.03);
  });

  it('rebuilds the promised shot across a half-time stop and tactic change', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const m = { ...input, seed, callMenu: menu('hold'), watch: true };
      const before = run(startMatch(m));
      if (before.stop?.kind !== 'call' || before.stop.offer.options[0].pick !== 'work') continue;
      const nextOwn = before.order.indexOf('atk', before.i + 1);
      if (before.minutes[nextOwn] <= 45) continue;
      const paused = run(startMatch({ ...m, calls: ['work'] }));
      expect(paused.stop).toEqual({ kind: 'half' });
      const resumedInput: MatchInput = {
        ...m, calls: ['work'], halfSeen: true, callMenu: { ...m.callMenu, second: 'press' },
        plan: { second: [{ axis: 'Fuel', d: 2, why: 'Half-time: Press', kind: 'plan' }] },
      };
      const resumed = run(startMatch(resumedInput));
      expect(resumed.chances.slice(0, paused.i)).toEqual(paused.chances);
      const work = before.stop.offer.options[0];
      expect(resumed.chances[nextOwn]).toMatchObject({ type: 'Through ball', pct: work.pct, ok: rng(subSeed(seed, nextOwn, 'u'))() < work.pctF! });
      expect(playMatch({ ...resumedInput, watch: false }).chances.slice(0, resumed.i)).toEqual(resumed.chances);
      return;
    }
    expect.unreachable('No first-half Work it offer with a second-half follow-up');
  });
});
