import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import type { FbPlayer } from '../../src/football/players/types';
import { foldNight } from '../../src/football/store/play';
import { switchTo4 } from '../../src/football/store/switch4';
import { worldWithPeople } from './fixture3a';

const date = '2026-12-01';
const values = { Pace: 10, Power: 10, Fuel: 10, Rest: 10, Routine: 10, Shape: 10 };
const month = (key: string, nights: number) => ({ month: key, values: Array.from({ length: nights }, () => values) });

it('founds only the immediately previous calendar month on the first, once', async () => {
  const { foundingOn } = await import('../../src/football/story4/founding');
  const months = [month('2026-11', 7), month('2026-12', 8)];
  expect(foundingOn('2026-12-02', months, [])).toBeUndefined();
  expect(foundingOn(date, months, [])).toMatchObject({ month: '2026-11', name: 'AFC November 2026', standIn: false });
  expect(foundingOn(date, months, ['2026-11'])).toBeUndefined();
  expect(foundingOn('2027-01-01', months, [])?.month).toBe('2026-12');
});

it('does not found a six-night month or fall back to an older one', async () => {
  const { foundingOn } = await import('../../src/football/story4/founding');
  expect(foundingOn(date, [month('2026-11', 6), month('2026-10', 10)], [])).toBeUndefined();
});

it.each([true, false])('folds the founding once and gives the announcement to the captain when available (%s)', async (hasCaptain) => {
  const w = await worldWithPeople(date);
  w.save.seasonOver = date;
  w.save.rivals = [{ clubId: 'zur', how: 'cup', since: addDays(date, -1) }];
  const rivals = structuredClone(w.save.rivals);
  for (let i = 1; i <= 7; i++) {
    const day = addDays(date, -i);
    w.h.days.set(day, { date: day, seal: { at: 0, values, flags: {} } });
  }
  const rowan: FbPlayer = {
    id: 'rowan', name: 'Rowan', unit: 'Pace', kind: 'steps', art: '', status: 'squad', signed: date, on: date,
    best: 50, bestOn: date, overall: 50, card: { tier: 'bronze', step: 1 }, versions: [], moments: [],
    apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
  switchTo4(w, date);
  w.roster.set(rowan.id, rowan);
  if (hasCaptain) w.save.part4!.captain = { id: rowan.id, unit: rowan.unit, since: date, season: w.season.id };

  foldNight(w, date, true);
  foldNight(w, date, true);
  foldNight(w, addDays(date, 1), true);

  expect(w.save.part4?.founded).toEqual(['2026-11']);
  expect(w.save.rivals).toEqual(rivals);
  expect(w.news.filter(({ id }) => id === `${date}:founded:2026-11`)).toEqual([expect.objectContaining({
    kind: 'club', text: expect.stringMatching(/^AFC November 2026 are founded:.*They join a division at the season's turn\.$/),
  })]);
  expect(w.stories.filter((s) => s.kind === 'old-self')).toEqual([expect.objectContaining({
    date, weight: 60, facts: { kind: 'old-self', month: '2026-11' }, spoils: null,
  })]);
  const openers = w.chat.filter((line) => /^old-self-\d+$/.test(line.lineId));
  expect(openers).toEqual([expect.objectContaining({
    date, text: expect.stringMatching(/\bNovember\b(?! 2026)/), spoils: null,
    speaker: { role: hasCaptain ? 'captain' : 'habit', name: rowan.name, ref: rowan.id },
  })]);
});

it('never touches the arrays of a part 4 state a dry run shares with the saved one', async () => {
  const { story4Night } = await import('../../src/football/store/story4');
  const w = await worldWithPeople(date);
  switchTo4(w, date);
  const outside = w.save.part4!;
  const before = structuredClone(outside);
  const dry = { ...w, save: { ...w.save } };
  story4Night(dry, date, [], [month('2026-11', 7)]);
  expect(dry.save.part4?.founded).toEqual(['2026-11']);
  expect(dry.save.part4).not.toBe(outside);
  expect(outside).toEqual(before);
});
