import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { createElement } from 'react';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import type { DeskState, Spend } from '../../src/football/desk/types';
import { loadClub } from '../../src/football/store/club';
import { loadDesk } from '../../src/football/store/desk';
import { loadTonight } from '../../src/football/store/hooks';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { go } from '../../src/router';
import { ClubHome } from '../../src/screens/football/club/ClubHome';
import { CAST_HOW, CastRoute, CongressRoute } from '../../src/screens/football/desk/Congress';
import { Football } from '../../src/screens/football/Football';
import { TonightView } from '../../src/screens/football/Tonight';

const queries = vi.hoisted(() => ({ values: {} as Record<string, unknown> }));
vi.mock('dexie-react-hooks', () => ({
  useLiveQuery: (query: () => unknown) =>
    Object.entries(queries.values).find(([name]) =>
      (name.startsWith('load') || name === 'congressViewOf') && query.toString().includes(name))?.[1],
}));
vi.mock('../../src/football/store/hooks', async (original) => ({
  ...await original<typeof import('../../src/football/store/hooks')>(),
  useSave: () => queries.values.save,
  useTonight: () => queries.values.tonight,
  usePlayers: () => [],
}));
vi.mock('../../src/screens/reports/Moved', () => ({
  Moved: ({ to }: { to: string }) => createElement('a', { href: `#${to}` }),
}));

const first = '2026-11-06';
const third = addDays(first, 2);
const closure = 'The Desk is closed. Staff run the club now; pick what to build next on the Ground.';
const morningAfter = (date: string) => atOn(addDays(date, 1), 4 * 60);
const save = async () => (await db.fbSave.get('save'))!;
let n = 0;
beforeEach(async () => {
  queries.values = {};
  setDatabase(new HealthDB(`fb-switch2b-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, first);
  for (let i = -1; i <= 2; i++) {
    await patchDay(addDays(first, i), { steps: 10000, sleep: { asleep: 1380, woke: 420 } });
  }
  await foundClub(first, { shirt: 'H1', crest: 'a' });
});

describe('the 2b switch', () => {
  it('switches on the first night, closes the Desk once and replays without changes', async () => {
    await playDue(morningAfter(first) - 1);
    expect(await save()).not.toHaveProperty('switch2b');
    await playDue(morningAfter(third));
    const after = await save();
    const news = await db.fbNews.toArray();
    const matches = await db.fbMatches.toArray();
    expect.soft(after).toHaveProperty('switch2b', { on: first });
    expect.soft(Object.keys(after.desk?.dice ?? {}).filter((date) => date >= first)).toEqual([]);
    expect.soft(after.tree?.gains.filter((g) => g.why === 'desk' && g.note !== 'The cast' && g.on >= first)).toEqual([]);
    expect.soft(news.filter((line) => line.text === closure)).toEqual([
      { id: `${first}:switch2b`, date: first, kind: 'club', text: closure },
    ]);
    expect(after.lastPlayed).toBe(third);
    expect(await playDue(morningAfter(third))).toEqual([]);
    expect(await save()).toEqual(after);
    expect(await db.fbNews.toArray()).toEqual(news);
    expect(await db.fbMatches.toArray()).toEqual(matches);
  });

  it('folds old spends and unused dice across a two-day offline gap before the switch', async () => {
    const spend = (day: string): Spend => ({
      id: `${day}:Pace`, day, axis: 'Pace', value: 4, job: 'column',
      effects: [{ kind: 'column', line: day, text: `Column from ${day}` }],
    });
    const dice: DeskState['dice'][string] = [
      { axis: 'Pace', value: 4, score: 10, reason: 'Steps' },
      { axis: 'Rest', value: 4, score: 10, reason: 'Sleep' },
      { axis: 'Fuel', value: 4, score: 10, reason: 'Food' },
    ];
    const desk: DeskState = {
      dice: { [addDays(first, 1)]: dice }, spends: [spend(first), spend(third)], clocks: [], courses: [],
    };
    await db.fbSave.update('save', { switch2b: { on: third }, builds: { queue: [] }, desk });
    await playDue(morningAfter(third));
    const after = await save();
    expect(after.lastPlayed).toBe(third);
    expect(after.switch2b).toEqual({ on: third });
    expect(after.desk).toEqual(desk);
    expect(await db.fbNews.get(`${addDays(first, 1)}:column:${first}`)).toMatchObject({ text: expect.stringContaining(`Column from ${first}`) });
    expect(await db.fbNews.get(`${addDays(third, 1)}:column:${third}`)).toBeUndefined();
    expect(after.tree?.gains.filter((g) => g.why === 'desk').map((g) => g.on)).toContain(addDays(first, 1));
    expect(after.tree?.gains.filter((g) => g.why === 'desk').map((g) => g.on)).not.toContain(third);
  });

  it('starts the open unfinished project with the most progress on the switch night', async () => {
    await db.fbSave.update('save', { arrivalCredit: first });
    await db.fbSave.update('save', { budget: 1 });
    await db.fbBundles.bulkPut([
      { id: 'plot', progress: {}, done: first },
      { id: 'kaai-stand', progress: { steps: 10, training: 2 } },
      { id: 'scoreboard', progress: { steps: 100 } },
    ]);
    await playDue(morningAfter(first));
    expect((await save()).builds).toEqual({ queue: [], current: 'kaai-stand' });
    expect(await db.fbBundles.get('kaai-stand')).toMatchObject({ progress: { steps: 10, training: 2 }, paid: first, work: 1 });
  });
});

describe('the retired Desk screens', () => {
  beforeEach(async () => {
    const t = (await loadTonight(first))!;
    const desk = { ...await loadDesk(t), dice: [{ axis: 'Pace', value: 4, score: 10, reason: '10,000 steps' }] };
    queries.values = { loadDesk: desk, loadClub: await loadClub(), loadLeague: null, save: t.save, tonight: t };
    navigate('/football/club');
  });

  it('renders Tonight and ClubHome without Desk text', () => {
    const t = queries.values.tonight as NonNullable<Awaited<ReturnType<typeof loadTonight>>>;
    const tonight = html(createElement(TonightView, { t: { ...t, save: { ...t.save, openings: [] } } }));
    const club = html(createElement(ClubHome));
    expect(tonight).toContain('Around tonight');
    expect(club).toContain('Around the club');
    expect.soft(tonight).not.toMatch(/\bthe desk\b/i);
    expect.soft(club).not.toMatch(/\bthe desk\b/i);
  });

  it('renders Congress, Cast and a cast member without the retired dice actions', async () => {
    await db.fbSave.update('save', { switch2b: { on: first } });
    const t = (await loadTonight(first))!;
    const desk = await loadDesk(t);
    const member = desk.view.cast!.members[0];
    queries.values = { loadDesk: desk, congressViewOf: { motions: [] }, save: t.save, tonight: t };

    navigate('/football/congress');
    const congress = html(createElement(CongressRoute));
    navigate('/football/cast');
    const cast = html(createElement(CastRoute));
    navigate(`/football/cast?member=${member.id}`);
    const detail = html(createElement(CastRoute));
    navigate(`/football/cast?scene=${member.id}:10`);
    const scene = html(createElement(CastRoute));
    expect(congress).toContain('Congress');
    expect(cast).toContain('The cast');
    expect(detail).toContain(member.name);
    expect(scene).toContain('Rank 10');
    for (const page of [congress, cast, detail, scene]) {
      expect.soft(page.match(/\b(?:die|dice)\b|\/football\/desk\/job/gi) ?? []).toEqual([]);
    }
    expect(JSON.stringify(CAST_HOW)).not.toMatch(/time at the desk|\bdice?\b/i);
  });

  it.each(['', '/job', '/course', '/questions'])('sends #/football/desk%s to the Club page', (suffix) => {
    navigate(`/football/desk${suffix}`);
    expect(html(createElement(Football)).includes('href="#/football/club"')).toBe(true);
  });
});

function navigate(path: string) {
  const push = vi.spyOn(history, 'pushState').mockImplementation((_state, _unused, url) => {
    window.location.hash = String(url);
  });
  try { go(path); } finally { push.mockRestore(); }
}
