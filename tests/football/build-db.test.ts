import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { moveBuildUp, queueBuild, unqueueBuild } from '../../src/football/store/build';
import { loadClub } from '../../src/football/store/club';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { emptyUser } from '../../src/football/tree/types';
import { GroundView } from '../../src/screens/football/club/Ground';

const first = '2026-11-06';
const morningAfter = (date: string) => atOn(addDays(date, 1), 4 * 60);
const save = async () => (await db.fbSave.get('save'))!;
let n = 0;

beforeEach(async () => {
  setDatabase(new HealthDB(`fb-build-${++n}`));
  await db.open();
  await foundClub(first, { shirt: 'H1', crest: 'a' });
  // Start the building tests with an undeveloped ground, before any arrival credit.
  await db.fbBundles.clear();
  await db.fbSave.update('save', { arrivalCredit: first });
  await playDue(morningAfter(first));
  await db.fbSave.update('save', { budget: 1 });
});

it('pays once at the start, opens the building on night five and replays without changes', async () => {
  await queueBuild('cafe-1');
  const start = addDays(first, 1);
  await playDue(morningAfter(start));
  expect((await save()).budget).toBe(0.98);
  expect(await db.fbBundles.get('cafe-1')).toMatchObject({ paid: start, work: 1 });
  expect(await db.fbBundles.get('cafe-1')).not.toHaveProperty('done');
  await unqueueBuild('cafe-1');
  await queueBuild('cafe-1');
  expect((await save()).builds).toEqual({ current: 'cafe-1', queue: [] });

  const finish = addDays(first, 5);
  await playDue(morningAfter(finish));
  const after = await save();
  const bundles = await db.fbBundles.toArray();
  const news = await db.fbNews.toArray();
  expect(after.budget).toBe(0.98);
  expect(after.openings?.filter((id) => id === 'cafe-1')).toEqual(['cafe-1']);
  expect(after.builds).toEqual({ queue: [] });
  expect(bundles.find((b) => b.id === 'cafe-1')).toMatchObject({ done: finish, paid: start, work: 5 });
  expect(news.filter((line) => line.id.endsWith(':built:cafe-1'))).toEqual([
    { id: `${finish}:built:cafe-1`, date: finish, kind: 'club', text: 'Burger van is built. By the away gate.' },
  ]);
  expect(await playDue(morningAfter(finish))).toEqual([]);
  expect(await save()).toEqual(after);
  expect(await db.fbBundles.toArray()).toEqual(bundles);
  expect(await db.fbNews.toArray()).toEqual(news);
});

it('limits the queue to three eligible unique buildings and supports reordering and removal', async () => {
  for (const id of ['training-video', 'long-road', 'physio', 'cafe-1', 'cafe-1', 'training-1', 'academy-1', 'shop-1']) {
    await queueBuild(id);
  }
  expect((await save()).builds?.queue).toEqual(['cafe-1', 'training-1', 'academy-1']);
  await moveBuildUp('academy-1');
  await unqueueBuild('cafe-1');
  await queueBuild('shop-1');
  expect((await save()).builds?.queue).toEqual(['academy-1', 'training-1', 'shop-1']);
});

it('announces a shortfall once across catch-up nights and starts the head when funded', async () => {
  await db.fbSave.update('save', { budget: 0.01 });
  await queueBuild('cafe-1');
  await queueBuild('ferry-1');
  const blocked = addDays(first, 1);
  await playDue(morningAfter(addDays(first, 3)));
  expect((await save()).builds?.queue).toEqual(['cafe-1', 'ferry-1']);
  expect(await db.fbBundles.get('ferry-1')).toBeUndefined();
  expect((await db.fbNews.toArray()).filter((line) => line.id.includes(':wait:'))).toEqual([
    { id: `${blocked}:wait:cafe-1`, date: blocked, kind: 'club', text: 'Burger van is waiting for €0.01m.' },
  ]);
  await db.fbSave.update('save', { budget: 1 });
  const funded = addDays(first, 4);
  await playDue(morningAfter(funded));
  expect(await db.fbBundles.get('cafe-1')).toMatchObject({ paid: funded, work: 1 });
  expect((await save()).builds?.queue).toEqual(['ferry-1']);
});

it('starts a waiting build on the night the season pays out', async () => {
  await db.fbSave.update('save', { budget: 0 });
  await queueBuild('cafe-1');
  const blocked = addDays(first, 1);
  await playDue(morningAfter(blocked));
  await db.fbSave.update('save', { seasonOver: blocked });
  const payday = addDays(blocked, 1);
  await playDue(morningAfter(payday));
  expect((await save()).phase).toBe('event');
  expect(await db.fbBundles.get('cafe-1')).toMatchObject({ paid: payday, work: 1 });
});

it('opens only queued stages and preserves the physio room effect', async () => {
  await db.fbSave.update('save', {
    moved: true, treeUser: { ...emptyUser(), researched: [{ id: 's-teahut', on: first, cost: 0 }] },
  });
  await db.fbBundles.bulkPut([
    { id: 'physio', progress: { meds: 20 } },
    { id: 'cafe-tea', progress: { steps: 8 } },
  ]);
  const physio = addDays(first, 1);
  await queueBuild('physio');
  await playDue(morningAfter(physio));
  expect(await save()).toMatchObject({ physioRoom: true, openings: ['physio'] });
  expect(await db.fbBundles.get('cafe-tea')).toEqual({ id: 'cafe-tea', progress: { steps: 8 } });

  const tea = addDays(physio, 1);
  await queueBuild('cafe-tea');
  await playDue(morningAfter(tea));
  expect(await save()).toMatchObject({ budget: 0.47, openings: ['physio', 'cafe-tea'] });
  expect(await db.fbNews.get(`${tea}:built:cafe-tea`)).toMatchObject({
    text: 'Tea hut is built. Chai at half-time: +1 Fuel on defence in the last 15 at home.',
  });
});

it('renders the active build, queue controls, prices and waiting amount on the Ground', async () => {
  const c = (await loadClub(morningAfter(first)))!;
  c.save.builds = { current: 'cafe-1', queue: ['shop-1', 'ferry-1', 'academy-1'] };
  c.bundles = [{ id: 'cafe-1', progress: {}, paid: first, work: 2 }];
  const markup = () => renderToStaticMarkup(createElement(GroundView, { c }));
  const current = markup();
  for (const label of ['Building now', 'Burger van', '2 of 5 days', 'Next', '↑', '✕', 'What can be built', '€0.02m', '5 days', 'Somewhere to train.', 'Build next']) {
    expect.soft(current).toContain(label);
  }
  expect.soft(current).toMatch(/<button[^>]*disabled[^>]*>Build next<\/button>/);
  expect.soft(current).not.toContain('desk’s project job');
  c.save.builds = { queue: ['shop-1'] };
  c.save.budget = 0.01;
  expect(markup()).toContain('Waiting for €0.04m');
});
