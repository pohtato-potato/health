import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { HealthDB, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { ARRIVAL_NEWS } from '../../src/football/parcel';
import type { FbPlayer } from '../../src/football/players/types';
import { newSeason2, OWN } from '../../src/football/store/season';
import { story4Night } from '../../src/football/store/story4';
import type { FbSeason, StoredMatch } from '../../src/football/store/tables';
import { clubEras, habitEras } from '../../src/football/story4/eras';
import { emptyPart4 } from '../../src/football/story4/types';
import { standings } from '../../src/football/table';
import { worldWithPeople } from './fixture3a';

let dbn = 0;
beforeEach(() => { setDatabase(new HealthDB(`fb-part4-eras-${++dbn}`)); });

const monday = '2026-01-05';
const week = (i: number) => addDays(monday, i * 7);
const names = (id: string) => id[0].toUpperCase() + id.slice(1);

function habits(length: number, active: (i: number) => string[]) {
  return Array.from({ length }, (_, i) => ({ week: week(i), active: new Set(active(i)) }));
}

it('names the six-week stretch between a habit starting and dropping', () => {
  const weeks = habits(14, (i) => ['steps', 'sleep', ...(i >= 4 && i < 10 ? ['squats'] : [])]);
  expect(habitEras(weeks, names)).toEqual([{
    id: `habit:${week(4)}`, kind: 'habit', name: 'The Squats era', from: week(4), to: addDays(week(10), -1),
    best: ['sleep', 'squats', 'steps'],
  }]);
  expect(habitEras(weeks.slice(0, -1), names)).toEqual([]);
});

it('yields at most one era from five weeks with a habit starting alongside steady habits', () => {
  const weeks = habits(5, (i) => ['steps', 'sleep', ...(i > 0 ? ['squats'] : [])]);
  expect(habitEras(weeks, names).length).toBeLessThanOrEqual(1);
});

it('leaves a confirmed start unnamed until an end boundary exists', () => {
  expect(habitEras(habits(12, (i) => i >= 4 ? ['squats'] : []), names)).toEqual([]);
});

it('names a drop after the most active remaining habit or the quiet', () => {
  const activity = (i: number) => i < 4 ? ['squats'] : i >= 8 ? ['stretch'] : [];
  expect(habitEras(habits(12, activity), names)[0].name).toBe('The quiet era');
  expect(habitEras(habits(12, (i) => ['steps', ...activity(i)]), names)[0].name).toBe('The Steps era');
});

it('counts a sustained eight-point move once and accepts a later move', () => {
  const weeks = habits(13, () => []).map((entry, i) => ({
    ...entry, means: { Fuel: i < 4 ? 50 : i < 8 ? 58 : 50 },
  }));
  expect(habitEras(weeks, names)).toEqual([{
    id: `habit:${week(4)}`, kind: 'habit', name: 'The Fuel era', from: week(4), to: addDays(week(8), -1), best: [],
  }]);
});

it('merges a short stretch forward and uses the following boundary for its name', () => {
  const weeks = habits(14, (i) => [...(i >= 4 && i < 10 ? ['squats'] : []), ...(i >= 6 ? ['stretch'] : [])]);
  expect(habitEras(weeks, names)).toMatchObject([{
    id: `habit:${week(4)}`, name: 'The Stretch era', from: week(4), to: addDays(week(10), -1),
  }]);
});

function match(i: number, opts: Partial<StoredMatch> = {}): StoredMatch {
  return {
    id: `match-${i}`, date: addDays(monday, i), season: 1, day: i + 1, comp: 'league',
    home: OWN, away: 'opp', opp: 'opp', result: 'W', watched: true, ...opts,
  } as StoredMatch;
}

function season(id: number, tier: 4 | 5 | 6, up = false, title = false): FbSeason {
  const start = week((id - 1) * 4);
  const tables = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] } as NonNullable<FbSeason['final']>['tables'];
  tables[tier] = standings([{ home: OWN, away: 'opp', score: title ? [2, 0] : [0, 2] }], [OWN, 'opp']);
  return {
    ...newSeason2(id, start, []), tierOf: { [OWN]: tier }, dates: { 28: addDays(start, 27) },
    bigcup: { id: 'bigcup', name: 'The Big Cup', size: 2, rounds: [] }, tiercups: {},
    final: { tables, up: up ? { [tier]: [OWN] } : {}, down: {} },
  };
}

it('books a 12-match unbeaten spell after a watched loss', () => {
  const run = Array.from({ length: 12 }, (_, i) => match(i, { result: i % 3 ? 'W' : 'D' }));
  const loss = match(12, { result: 'L' });
  expect(clubEras([], run)).toEqual([]);
  expect(clubEras([], [...run, { ...loss, watched: false }])).toEqual([]);
  expect(clubEras([], [...run.slice(0, 6), { ...run[6], watched: false }, ...run.slice(7), loss])).toEqual([]);
  expect(clubEras([], [loss, ...run.toReversed()])).toEqual([{
    id: `club:unbeaten:${monday}`, kind: 'club', name: 'The 12-match unbeaten run', from: monday,
    to: run[11].date, best: [],
  }]);
});

it('books a title season and consecutive promotions without revealing unwatched league results', () => {
  const seasons = [season(1, 6, true), season(2, 5, true), season(3, 4, false, true)];
  expect(clubEras(seasons, []).map(({ name }) => name)).toEqual(['The rise: Div 6 to Div 4', 'The Div 4 title era']);
  expect(clubEras(seasons, [match(0, { watched: false }), match(60, { season: 3, watched: false })])).toEqual([]);
});

it('books a Big Cup win only once its final is watched', () => {
  const s = season(1, 6);
  s.bigcup.winner = OWN;
  s.bigcup.rounds.push({ name: 'Final', day: 26, ties: [{ home: OWN, away: 'opp', winner: OWN }] });
  const final = match(25, { comp: 'bigcup', round: 'The Big Cup, Final' });
  expect(clubEras([s], [{ ...final, watched: false }])).toEqual([]);
  expect(clubEras([s], [final])).toMatchObject([{
    id: `club:bigcup:${monday}`, name: 'The Big Cup run', from: monday, to: final.date,
  }]);
});

it('snapshots squad means and announces a completed era once on Monday', async () => {
  const w = await worldWithPeople(monday);
  const squats: FbPlayer = {
    id: 'squats', kind: 'exercise', name: 'Squats', unit: 'Power', status: 'squad', overall: 80,
    art: '', signed: monday, on: monday, best: 80, bestOn: monday,
    card: { tier: 'bronze', step: 1 }, versions: [], moments: [], apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
  w.roster.clear();
  w.roster.set(squats.id, squats)
    .set('press', { ...squats, id: 'press', name: 'Press', overall: 60 })
    .set('rows', { ...squats, id: 'rows', name: 'Rows', status: 'reserve', overall: 99 });
  w.habitIndex = new Map([['squats', new Set([
    ...Array.from({ length: 6 }, (_, i) => [week(i + 4), addDays(week(i + 4), 1)]).flat(),
    week(10), // One logged day still counts as inactive.
  ])]]);
  w.save.part4 = {
    ...emptyPart4(), unitWeeks: Array.from({ length: 104 }, (_, i) => ({ week: week(i - 90), means: {} })),
  };

  const date = week(14);
  const id = `habit:${week(4)}`;
  story4Night(w, addDays(date, -1), []);
  expect(w.save.part4.eras).toEqual([]);
  expect(w.save.part4.unitWeeks.at(-1)?.week).toBe(week(13));
  story4Night(w, date, []);
  story4Night(w, date, []);
  expect(w.save.part4.unitWeeks).toHaveLength(104);
  expect(w.save.part4.unitWeeks.at(-1)).toEqual({ week: date, means: { Power: 70 } });
  expect(w.save.part4.eras.map((era) => era.id)).toEqual([id]);
  expect(w.stories.filter((line) => line.kind === 'era')).toMatchObject([{
    date, weight: 65, facts: { kind: 'era', era: 'habit', name: 'The Squats era', from: week(4), to: addDays(week(10), -1) },
  }]);
  const news = w.news.filter((line) => line.id === `${date}:habit-era:${id}`);
  expect(news).toMatchObject([{ kind: 'club', text: 'The Squats era (2 Feb to 15 Mar) is in the history book.' }]);
  expect(ARRIVAL_NEWS.test(news[0].id)).toBe(false);
  expect(w.chat.some((line) => line.lineId.startsWith('era-') && line.text.includes('The Squats era'))).toBe(true);
});

it('records an era that ended before the switch quietly', async () => {
  const w = await worldWithPeople(monday);
  const squats: FbPlayer = {
    id: 'squats', kind: 'exercise', name: 'Squats', unit: 'Power', status: 'squad', overall: 80,
    art: '', signed: monday, on: monday, best: 80, bestOn: monday,
    card: { tier: 'bronze', step: 1 }, versions: [], moments: [], apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
  w.roster.clear();
  w.roster.set(squats.id, squats);
  w.habitIndex = new Map([['squats', new Set(Array.from({ length: 6 }, (_, i) => [week(i + 4), addDays(week(i + 4), 1)]).flat())]]);
  w.save.part4 = emptyPart4();
  w.save.switch4 = { on: week(13) };
  story4Night(w, week(14), []);
  expect(w.save.part4.eras.map((era) => era.name)).toEqual(['The Squats era']);
  expect(w.stories.filter((s) => s.kind === 'era')).toEqual([]);
  expect(w.news.filter((n) => n.id.includes(':habit-era:'))).toEqual([]);
});
