import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import type { FbPlayer } from '../../src/football/players/types';
import { legendId } from '../../src/football/rivals';
import { loadTonight } from '../../src/football/store/hooks';
import { OWN } from '../../src/football/store/season';
import { story4Night } from '../../src/football/store/story4';
import { switchTo4 } from '../../src/football/store/switch4';
import type { StoredMatch } from '../../src/football/store/tables';
import type { ChanceEvent } from '../../src/football/types';
import { worldWithPeople } from './fixture3a';

const date = '2026-12-06';
const rival = 'zur';
const values = { Pace: 10, Power: 10, Fuel: 10, Rest: 10, Routine: 10, Shape: 10 };

function match(daysAgo: number, opts: Partial<StoredMatch> = {}): StoredMatch {
  const day = addDays(date, -daysAgo);
  const score: [number, number] = [1, 1];
  return {
    id: day, date: day, season: 1, day: 3, comp: 'league', round: 'Matchday 3',
    home: OWN, away: opts.opp ?? rival, opp: rival, braboHome: true, values, flags: {},
    events: { seed: 1, chances: [], score: opts.score ?? score, xg: [1, 1], moments: [] },
    score, result: 'D', watched: true, rotation: false, auto: false, ...opts,
  };
}

function lateLoss(opp = rival): StoredMatch {
  const m = match(3, { opp, home: opp, away: OWN, braboHome: false, score: [3, 2], result: 'L' });
  const goals: Pick<ChanceEvent, 'minute' | 'side' | 'ok'>[] = [
    { minute: 90, side: 'def', ok: false }, { minute: 91, side: 'atk', ok: true },
  ];
  m.events.chances = goals.map((c) => ({ type: 'Break', mods: [], values, reach: 1, pct: 50, land: [0, 0], glDist: null, ...c }));
  m.credits = [
    { i: 1, kind: 'goal', player: 'rowan', name: 'Rowan', line: '', unit: 'Pace' },
    { i: 0, kind: 'opp-goal', player: 'vale', name: 'Vale', line: '' },
  ];
  return m;
}

it('keeps five watched meetings, the full series record and the newest widest win', async () => {
  const { rivalMemory, callbackLine } = await import('../../src/football/story4/memory');
  const meetings = [
    match(7, { score: [4, 0], result: 'W' }), match(2), match(6, { score: [5, 1], result: 'W' }),
    match(3, { score: [1, 0], result: 'W' }), match(5, { score: [0, 2], result: 'L' }), match(4), match(1),
    match(0, { watched: false, score: [9, 0], result: 'W', comp: 'bigcup', round: 'Final' }),
    match(0, { opp: 'hul' }),
  ];
  const mem = rivalMemory(meetings, rival);
  expect(mem.record).toEqual({ w: 3, d: 3, l: 1 });
  expect(mem.last.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5].map((n) => match(n).id));
  expect(mem.biggest?.id).toBe(match(6).id);
  expect(callbackLine(mem)).toBe('Last time: 1–1.');
  expect(callbackLine(rivalMemory([meetings[7]], rival))).toBeUndefined();
});

it('gives a final priority over wider league and semi-final wins', async () => {
  const { rivalMemory } = await import('../../src/football/story4/memory');
  const final = match(4, { comp: 'continental', round: 'The Continental Cup, Final', score: [1, 0], result: 'W' });
  const playoff = match(5, { comp: 'playoff', round: 'Playoff final', score: [2, 0], result: 'W' });
  const others = [
    match(2, { comp: 'bigcup', round: 'Semi-final', score: [5, 0], result: 'W' }),
    match(3, { round: 'Final matchday', score: [6, 0], result: 'W' }),
  ];
  expect(rivalMemory([...others, final], rival).biggest?.id).toBe(final.id);
  expect(rivalMemory([...others, playoff], rival).biggest?.id).toBe(playoff.id);
});

it('puts Brabo first and names the winning side’s last goal ahead of a later consolation', async () => {
  const { rivalMemory, callbackLine } = await import('../../src/football/story4/memory');
  const m = lateLoss();
  const mem = rivalMemory([m], rival);
  expect(mem.last[0]).toMatchObject({
    score: [2, 3], lateWinner: { name: 'Vale', minute: 90 },
    scorers: [{ name: 'Vale', minute: 90, ours: false }, { name: 'Rowan', minute: 91, ours: true }],
  });
  expect(callbackLine(mem)).toBe('Last time: 2–3, Vale in the 90th.');
  expect(callbackLine(rivalMemory([{ ...m, score: [4, 2] }], rival))).toBe('Last time: 2–4, Rowan in the 91st.');
  // The fold writes away results in Brabo order even though its fixture result is home first.
  expect(callbackLine(rivalMemory([{ ...m, score: [2, 3] }], rival))).toBe('Last time: 2–3, Vale in the 90th.');
  m.events.chances.push({ ...m.events.chances[0], minute: 92 });
  expect(rivalMemory([m], rival).last[0].lateWinner).toBeUndefined();
});

it('shows the Tonight note only for a saved rival or the legend rival', async () => {
  const w = await worldWithPeople(date);
  switchTo4(w, date);
  const opp = (await loadTonight(date))!.fixture!.opp;
  await db.fbMatches.put(lateLoss(opp));
  await db.fbSave.put({ ...w.save, rivals: [] });
  expect((await loadTonight(date))?.rivalNote).toBeUndefined();
  await db.fbSave.put({ ...w.save, rivals: [{ clubId: opp, since: date, how: 'cup' }] });
  expect((await loadTonight(date))?.rivalNote).toBe('Last time: 2–3, Vale in the 90th.');

  const season = (await db.fbSeasons.get(w.save.season))!;
  const tier = season.tierOf[OWN];
  season.fixtures[tier][0] = [[OWN, legendId()]];
  await db.fbSeasons.put(season);
  await db.fbSave.put({ ...w.save, rivals: [] });
  await db.fbMatches.put(lateLoss(legendId()));
  expect((await loadTonight(date))?.rivalNote).toBe('Last time: 2–3, Vale in the 90th.');
});

it.each(['rival', 'legend', 'other', 'unwatched'] as const)('chooses the earlier watched callback in post-match chat for %s', async (kind) => {
  const w = await worldWithPeople(date);
  switchTo4(w, date);
  const opp = kind === 'legend' ? legendId() : rival;
  w.save.rivals = kind === 'rival' || kind === 'unwatched' ? [{ clubId: opp, since: date, how: 'cup' }] : [];
  for (const [id, name] of [['rowan', 'Rowan'], ['ellis', 'Ellis']]) {
    const p: FbPlayer = {
      id, name, unit: 'Pace', kind: 'steps', art: '', status: 'squad', signed: date, on: date,
      best: 50, bestOn: date, overall: 50, card: { tier: 'bronze', step: 1 }, versions: [], moments: [],
      apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
    };
    w.roster.set(id, p);
  }
  const current = match(0, { opp });
  w.past = [{ ...lateLoss(opp), watched: kind !== 'unwatched' }, match(-1, { opp })];
  w.matches = [current];
  story4Night(w, date, []);
  expect(w.chat.some((line) => line.spoils === current.id)).toBe(true);
  const callback = w.chat.find((line) => line.lineId.startsWith('match-callback'));
  if (kind === 'rival' || kind === 'legend') {
    expect(callback).toMatchObject({ text: expect.stringContaining('Last time: 2–3, Vale in the 90th.'), spoils: current.id });
  } else {
    expect(callback).toBeUndefined();
  }
});

it('hides a staff line behind the last unseen Brabo match of its night, whether stored or still waiting', async () => {
  const { visibleChat } = await import('../../src/football/store/story4');
  const staffEvent = [{ staff: 'club-doctor', weight: 50, vars: {} }];
  const run = async (matches: StoredMatch[]) => {
    const w = await worldWithPeople(date);
    switchTo4(w, date);
    w.matches = matches;
    w.save.part4 = { ...w.save.part4!, chatted: matches.map(({ id }) => id) };
    story4Night(w, date, staffEvent);
    return w;
  };

  const auto = await run([match(0, { id: 'only', watched: false, auto: true })]);
  const line = auto.chat.find((l) => l.speaker.ref === 'club-doctor')!;
  expect(line.spoils).toBe('only');
  expect(visibleChat(auto.chat, () => false)).not.toContain(line);
  expect(visibleChat(auto.chat, (id) => id === 'only')).toContain(line);

  const double = await run([
    match(0, { id: 'one', leg: 1, watched: false }), match(0, { id: 'two', leg: 2, watched: false }),
  ]);
  expect(double.chat.find((l) => l.speaker.ref === 'club-doctor')?.spoils).toBe('two');
  const half = await run([match(0, { id: 'one', leg: 1, watched: false }), match(0, { id: 'two', leg: 2 })]);
  expect(half.chat.find((l) => l.speaker.ref === 'club-doctor')?.spoils).toBe('one');
  const none = await run([match(0, { id: 'seen' })]);
  expect(none.chat.find((l) => l.speaker.ref === 'club-doctor')?.spoils).toBeNull();
});

it('gives a match watched days late its line on the next fold, spoiled by its own id', async () => {
  const w = await worldWithPeople(date);
  switchTo4(w, date);
  for (const [id, name] of [['rowan', 'Rowan'], ['ellis', 'Ellis']]) {
    w.roster.set(id, {
      id, name, unit: 'Pace', kind: 'steps', art: '', status: 'squad', signed: date, on: date,
      best: 50, bestOn: date, overall: 50, card: { tier: 'bronze', step: 1 }, versions: [], moments: [],
      apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
    });
  }
  const late = match(3, { id: 'late', watched: true });
  const stale = match(9, { id: 'stale', watched: true });
  w.past = [stale];
  w.matches = [late];
  story4Night(w, date, []);
  const lines = w.chat.filter((l) => l.spoils === 'late');
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.every((l) => l.date === date)).toBe(true);
  expect(w.chat.some((l) => l.spoils === 'stale')).toBe(false);
  expect(w.save.part4?.chatted).toEqual(['late']);
  w.chat = [];
  story4Night(w, addDays(date, 1), []);
  expect(w.chat.some((l) => l.spoils === 'late')).toBe(false);
});
