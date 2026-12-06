import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { chanceOf, chancePercents } from '../../src/football/chance';
import { clubById } from '../../src/football/data/load';
import { opponentFor } from '../../src/football/opponent';
import * as engine from '../../src/football/engine';
import { creditsFor } from '../../src/football/players/credit';
import { loadChances } from '../../src/football/store/chance';
import { loadTonight } from '../../src/football/store/hooks';
import { finishPaused, kickOff, saveWorld, startWatching, tonightInput, waitingInput } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { waitingOf } from '../../src/football/store/waiting';
import { allAxes, type ChanceEvent, type MatchEvents } from '../../src/football/types';
import { personFromSnapshot, xiOf } from '../../src/football/world/people';
import { axisAdjust, bandExpected, playerExpected } from '../../src/football/world/strength';
import * as market from '../../src/football/world/market';
import { visibleStories } from '../../src/football/world/stories';
import { GoalView } from '../../src/screens/football/match/Live';
import { sampleSnapshot, worldWithPeople } from './fixture3a';

const date = '2026-12-06';
const squad = Object.values(sampleSnapshot().clubs)[0];

async function fixture(switchDate = date) {
  const w = await worldWithPeople(date);
  w.save.switch3a = { on: switchDate };
  const tier = w.season.tierOf[OWN];
  const tie = w.season.fixtures[tier][0].find((pair) => pair.includes(OWN))!;
  const oppId = tie.find((id) => id !== OWN)!;
  for (const p of w.people.values()) if (p.clubId === oppId) w.people.delete(p.id);
  // XIs are measured on the player scale (the snapshot's line), not the club bands.
  const expected = playerExpected(bandExpected(tier));
  const base = w.clubs.get(oppId)!.rating;
  const players = [...squad.xi, ...squad.youth].map((p, i) => personFromSnapshot(
    { ...p, rating: expected + 8, name: `Fixture Player ${i}` },
    `fixture:${i}`, i < 11 ? 'player' : 'youth', oppId, date,
  ));
  for (const p of players) w.people.set(p.id, p);
  const banned = players.find((p) => p.position === 'FW')!;
  banned.banned = 1;
  expect(await saveWorld(w, w.save, () => true)).toBe(true);
  return { oppId, base, expected, banned, xi: xiOf(w.people.values(), oppId) };
}

const goal: ChanceEvent = {
  side: 'def', minute: 28, type: 'Cross', values: allAxes(10), ok: false,
  pct: 42, mods: [], reach: 0.7, land: [0, 0], glDist: null,
};

describe('world opponents', () => {
  it('adjusts rating and each axis from the XI, within its caps', () => {
    const club = clubById(Object.keys(sampleSnapshot().clubs)[0]);
    const expected = 80;
    const xi = squad.xi.map((p, i) => personFromSnapshot(
      { ...p, rating: p.position === 'FW' ? 100 : p.position === 'DF' ? 60 : 86 },
      String(i), 'player', club.id, date,
    ));
    const adjustments = axisAdjust(xi, expected);
    expect(adjustments).toEqual({
      shrinks: { Pace: 2, Power: 2, Fuel: 1.5 },
      presses: { Rest: -2, Shape: -2, Routine: 1.5 },
    });
    const before = opponentFor(club, { rating: 80 });
    const strong = xi.map((p) => ({ ...p, rating: 86 }));
    const after = opponentFor(club, { rating: 80, xi: strong, expected });
    expect(after.rating).toBe(86);
    expect(after.shrinks.Pace).toBeCloseTo((before.shrinks.Pace ?? 0) - 1.5);
    expect(after.presses.Routine).toBeCloseTo((before.presses.Routine ?? 0) - 1.5);
  });

  it('shows the kick-off win percentage and freezes the eligible XI at setup', async () => {
    const { oppId, base, expected, banned, xi } = await fixture();
    const shown = (await loadChances(date)).find((m) => m.comp === 'league')!;
    const preview = (await tonightInput(date))!.all.find((m) => m.comp === 'league')!;
    expect(preview.oppId).toBe(oppId);
    expect((await loadTonight(date))?.oppTonight).toEqual(preview.input.opp);
    expect(preview.input.opp.rating).toBe(base + 6);
    await kickOff(date);
    const save = (await db.fbSave.get('save'))!;
    const p = waitingOf(save).find((m) => m.prep.comp === 'league')!;
    expect(p.prep.oppXi?.map(({ id }) => id)).toEqual(xi.map(({ id }) => id));
    expect(p.prep.oppXi?.some((x) => x.id === banned.id)).toBe(false);
    expect((await db.fbPeople.get(banned.id))?.banned).toBe(0);

    await db.fbPeople.where('clubId').equals(oppId).modify({ rating: expected - 20, name: 'Changed after setup' });
    const kicked = (await startWatching(p.id))!;
    const used = (await waitingInput(kicked.id))!;
    expect(used.opp).toEqual(preview.input.opp);
    expect((await loadTonight(date))?.oppTonight).toEqual(used.opp);
    expect(chancePercents(chanceOf(used))[0]).toBe(chancePercents(shown.now)[0]);
    expect(kicked.prep.oppXi?.map(({ name }) => name)).toEqual(xi.map(({ name }) => name));
  });

  it('tops up an XI of ten when a ban leaves no available youth', async () => {
    const { oppId } = await fixture();
    const rows = await db.fbPeople.where('clubId').equals(oppId).toArray();
    await db.fbPeople.bulkDelete(rows.filter((p) => p.kind === 'youth').map((p) => p.id));
    await kickOff(date);
    const waiting = waitingOf(await db.fbSave.get('save')).find((m) => m.prep.comp === 'league')!;
    expect(waiting.prep.oppXi).toHaveLength(11);
    expect(waiting.prep.oppXi?.some((p) => p.position === 'GK')).toBe(true);
    expect((await db.fbPeople.where('clubId').equals(oppId).toArray()).some((p) => p.invented && p.kind === 'youth')).toBe(true);
  });

  it('keeps a pre-switch opponent when the waiting match kicks off after the switch', async () => {
    const switchDate = addDays(date, 1);
    const { oppId, base } = await fixture(switchDate);
    const preview = (await tonightInput(date))!.input;
    const legacy = opponentFor(clubById(oppId), { rating: base });
    expect(preview.opp).toEqual(legacy);
    await kickOff(date);
    const p = waitingOf(await db.fbSave.get('save')).find((m) => m.date === date)!;
    expect(p.prep.oppXi).toBeUndefined();
    await kickOff(switchDate);
    expect((await startWatching(p.id))!.input.opp).toEqual(legacy);
  });

  it('tags result stories and manager input with the assistant-finished Brabo match id', async () => {
    const { oppId } = await fixture();
    await kickOff(date);
    const save = (await db.fbSave.get('save'))!;
    const waiting = waitingOf(save).find((m) => m.prep.comp === 'league')!;
    const striker = waiting.prep.oppXi!.find((p) => p.position === 'FW')!;
    const before = (await db.fbPeople.get(striker.id))!;
    await db.fbPeople.put({ ...before, total: { ...before.total, goals: 49 } });
    waiting.prep.oppXi = [striker];
    await db.fbSave.put(save);
    const simulate = vi.spyOn(engine, 'playMatch').mockReturnValue({
      seed: 7, score: [0, 4], xg: [0, 4], moments: [],
      chances: [15, 23, 55, 72].map((minute) => ({ ...goal, minute })),
    });
    const managers = vi.spyOn(market, 'managerCheck');
    try {
      const match = (await finishPaused({ how: 'assistant', id: waiting.id }))!;
      expect(match.watched).toBe(false);
      const stories = await db.fbStories.toArray();
      const result = stories.find((s) => s.facts.kind === 'result' && s.facts.matchId === match.id)!;
      expect(result).toMatchObject({ spoils: match.id });
      const hatTrick = stories.find((s) => s.facts.kind === 'goals' && s.facts.matchId === match.id);
      expect(hatTrick).toMatchObject({ spoils: match.id, facts: { personId: striker.id, count: 4, milestone: 50 } });
      expect((await db.fbPeople.get(striker.id))?.total.goals).toBe(53);
      expect(visibleStories(stories, () => false)).not.toContain(result);
      expect(visibleStories(stories, () => false)).not.toContain(hatTrick);
      await kickOff(addDays(date, 1));
      expect(managers.mock.calls[0][1]).toContainEqual(expect.objectContaining({ id: oppId, spoils: match.id }));
    } finally {
      managers.mockRestore();
      simulate.mockRestore();
    }
  });

  it('names the opponent who scored or missed a big chance', async () => {
    await fixture();
    await kickOff(date);
    const save = (await db.fbSave.get('save'))!;
    const p = waitingOf(save).find((m) => m.prep.comp === 'league')!;
    const oppXi = [
      { id: 'keeper', name: 'Fixture Keeper', position: 'GK' as const, rating: 100 },
      { id: 'scorer', name: 'Fixture Striker', position: 'FW' as const, rating: 80 },
    ];
    const events: MatchEvents = {
      seed: 7, score: [0, 1], xg: [0, 2], moments: [],
      chances: [goal, { ...goal, minute: 39, ok: true, pct: 20 }, { ...goal, minute: 41, ok: true, pct: 70 }],
    };
    const legacy = creditsFor(events, p.prep.xi, 'Fixture FC');
    const credits = creditsFor(events, p.prep.xi, 'Fixture FC', undefined, undefined, oppXi);
    const scored = credits.find((c) => c.i === 0);
    expect(scored).toMatchObject({ kind: 'opp-goal', player: 'scorer', name: 'Fixture Striker' });
    expect(credits).toContainEqual(expect.objectContaining({ i: 1, kind: 'opp-miss', player: 'scorer' }));
    expect(credits.filter((c) => c.kind !== 'opp-goal' && c.kind !== 'opp-miss')).toEqual(legacy);
    const html = renderToStaticMarkup(createElement(GoalView, { c: goal, p, save, score: [0, 1], mine: [], credit: scored, onOn: () => {} }));
    expect(html).toContain('Fixture Striker');
  });
});
