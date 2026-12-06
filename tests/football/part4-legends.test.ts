import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { addDays, atOn } from '../../src/domain/dates';
import type { FbPlayer } from '../../src/football/players/types';
import { usePlayer, usePlayerRating, useSave } from '../../src/football/store/hooks';
import { foldNight } from '../../src/football/store/play';
import { markLegends4 } from '../../src/football/store/story4';
import { switchTo4 } from '../../src/football/store/switch4';
import { legendMark, sessionsFor } from '../../src/football/story4/legends';
import { PlayerPage } from '../../src/screens/football/players/Screens';
import { worldWithPeople } from './fixture3a';

vi.mock('../../src/football/store/hooks', { spy: true });
afterEach(() => vi.restoreAllMocks());

const date = '2026-12-06';
const day = (n: number) => addDays(date, n);

function player(overrides: Partial<FbPlayer> = {}): FbPlayer {
  return {
    id: 'pace:steps', name: 'Steps', unit: 'Pace', kind: 'steps', art: '', status: 'squad',
    signed: day(-500), on: date, best: 50, bestOn: date, overall: 50,
    card: { tier: 'bronze', step: 1 }, versions: [], moments: [], apps: 0,
    goals: 0, saves: 0, seasons: [], limitBreaks: [],
    ...overrides,
  };
}

it('uses the nearer mark, bounds progress and counts logged days through both endpoints', () => {
  const habit = player({ signed: day(-730) });
  expect(legendMark(habit, { today: date, founded: day(-500), sessions: 212 }))
    .toEqual({ progress: 212 / 300, label: '212 of 300 sessions' });
  expect(legendMark(habit, { today: date, founded: day(-500), sessions: 0 }).label)
    .toBe('1 year 4 months of 2 years');
  expect(legendMark(habit, { today: date, founded: day(-729), sessions: 0 }).why).toBeUndefined();
  expect(legendMark(habit, { today: date, founded: day(-730), sessions: 0 }))
    .toMatchObject({ progress: 1, why: 'years' });
  expect(legendMark(player({ realId: 'rook', signed: day(-730) }), { today: date, founded: day(-10), sessions: 300 }).why).toBe('years');
  expect(legendMark(player({ realId: 'rook', apps: 101 }), { today: date, founded: date, sessions: 0 }))
    .toEqual({ progress: 1, why: 'matches', label: '100 of 100 matches' });
  expect(legendMark(player({ signed: day(1) }), { today: date, founded: date, sessions: 0 }).progress).toBe(0);
  expect(sessionsFor(new Set([day(-2), day(-1), date, day(1)]), day(-1), date)).toBe(2);
});

it('awards a 300-session legend once over two folded nights, with an ordered testimonial', async () => {
  const w = await worldWithPeople(date);
  const hero = player();
  const captain = player({ id: 'captain', name: 'Miles', unit: 'Shape', kind: 'weigh-in', overall: 60 });
  const teammate = player({ id: 'teammate', name: 'Oats', unit: 'Fuel', kind: 'calories' });
  w.roster.set(hero.id, hero).set(captain.id, captain).set(teammate.id, teammate);
  w.save.founded = hero.signed;
  w.save.seasonOver = date;
  for (let i = -299; i <= 0; i++) {
    w.h.days.set(day(i), { date: day(i), steps: 9000 });
  }
  switchTo4(w, date);
  w.save.part4!.captain = { id: captain.id, unit: captain.unit, since: date, season: w.season.id };

  foldNight(w, date, true);
  foldNight(w, day(1), true);

  expect(w.roster.get(hero.id)?.clubLegend).toEqual({ on: date, why: 'sessions' });
  expect(w.news).toContainEqual(expect.objectContaining({ text: 'Steps is a Club legend: 300 sessions.' }));
  expect(w.stories.filter((s) => s.kind === 'legend')).toEqual([expect.objectContaining({
    date, weight: 95,
    facts: { kind: 'legend', subject: hero.id, real: false, why: 'sessions' },
    subjects: { clubs: [], people: [], habits: [hero.id] },
  })]);
  const thread = w.chat.filter((line) => line.lineId.startsWith('legend-'));
  expect(thread.map((line) => line.speaker.ref)).toEqual([hero.id, captain.id, teammate.id]);
  expect(thread[1].speaker.role).toBe('captain');
  expect(new Set(thread.map((line) => line.thread)).size).toBe(1);
  expect(w.save.treeUser?.opened.filter((entry) => entry.id === `${date}:card:legend:${hero.id}`)).toHaveLength(1);
  expect(w.save.part4?.honours).toEqual([{ id: hero.id, name: hero.name, real: false, on: date, why: 'sessions' }]);
});

it('marks real appearances as matches, honours new old-rule legends and skips prior legends', async () => {
  const w = await worldWithPeople(date);
  const rookie = player({ id: 'real:rook', realId: 'rook', apps: 100, name: 'Rook' });
  const veteran = player({ id: 'veteran', apps: 100 });
  const prior = player({ id: 'prior', clubLegend: { on: day(-1), why: 'record' } });
  w.roster.set(rookie.id, rookie).set(veteran.id, veteran).set(prior.id, prior);
  w.save.seasonOver = date;

  foldNight(w, date, true);

  expect(w.roster.get(rookie.id)?.clubLegend).toEqual({ on: date, why: 'matches' });
  expect(w.roster.get(prior.id)?.clubLegend).toEqual(prior.clubLegend);
  expect(w.save.part4?.honours.map(({ id, why }) => [id, why])).toEqual([[rookie.id, 'matches'], [veteran.id, 'apps']]);
  expect(w.stories.filter((s) => s.kind === 'legend')).toHaveLength(2);
  expect(w.stories).toContainEqual(expect.objectContaining({
    facts: { kind: 'legend', subject: rookie.id, real: true, why: 'matches' },
    subjects: { clubs: [], people: ['rook'], habits: [rookie.id] },
  }));
  const threads = w.chat.filter((line) => line.lineId.startsWith('legend-'));
  expect(threads.filter((line) => /^legend-\d+$/.test(line.lineId)).map((line) => line.speaker.ref)).toEqual([rookie.id, veteran.id]);
  expect(threads).toHaveLength(6);
  expect(new Set(threads.map((line) => line.lineId)).size).toBe(6);
});

it('marks tenure on day 730 of the club, including for reserves', async () => {
  const w = await worldWithPeople(date);
  const p = player({ status: 'reserve', signed: day(-800) });
  w.roster.set(p.id, p);
  w.save.founded = day(-729);
  switchTo4(w, date);

  markLegends4(w, date);
  expect(w.roster.get(p.id)?.clubLegend).toBeUndefined();
  markLegends4(w, day(1));
  expect(w.roster.get(p.id)?.clubLegend).toEqual({ on: day(1), why: 'years' });
});

it('queues the 90% chat beat only once and stores the session count', async () => {
  const w = await worldWithPeople(date);
  const p = player();
  w.roster.set(p.id, p);
  w.save.founded = p.signed;
  w.habitIndex = new Map([[p.id, new Set(Array.from({ length: 272 }, (_, i) => day(i - 269)))]]);
  switchTo4(w, date);

  markLegends4(w, day(-2));
  markLegends4(w, day(-1));
  markLegends4(w, date);
  markLegends4(w, day(1));
  markLegends4(w, day(2));

  expect(w.roster.get(p.id)?.clubLegend).toBeUndefined();
  expect(w.save.part4?.near).toEqual([p.id]);
  expect(w.save.part4?.sessions).toEqual({ [p.id]: 272 });
  expect(w.chatEvents).toEqual([{ kind: 'near-legend', name: p.name, what: '270 of 300 sessions', weight: 45, spoils: null }]);
});

it('shows the legend bar on the player page after the switch', async () => {
  const w = await worldWithPeople(date);
  const p = player({ signed: day(-400) });
  const now = vi.spyOn(Date, 'now').mockReturnValue(atOn(date, 720));
  vi.mocked(usePlayer).mockReturnValue(p);
  vi.mocked(usePlayerRating).mockReturnValue(null);
  vi.mocked(useSave).mockReturnValue(w.save);
  const render = () => renderToStaticMarkup(createElement(PlayerPage, { id: p.id }));
  expect(render()).not.toContain('212 of 300 sessions');
  switchTo4(w, date);
  w.save.founded = p.signed;
  w.save.part4!.sessions = { [p.id]: 212 };
  expect(render()).toContain('role="img" aria-label="212 of 300 sessions"');
  expect(render()).toContain('>212 of 300 sessions<');
  vi.mocked(usePlayer).mockReturnValue(player({ clubLegend: { on: date, why: 'sessions' } }));
  expect(render()).toContain('Club legend since');
  expect(render()).not.toContain('212 of 300 sessions');
  vi.mocked(usePlayer).mockReturnValue(player({ realId: 'rook', apps: 92, signed: date }));
  expect(render()).toContain('role="img" aria-label="92 of 100 matches"');
  now.mockRestore();
});
