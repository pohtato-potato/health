// Legacy Desk readers and pre-switch folds through the store.
import './helpers/legacyWorld1';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDay, patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, TABLES, db, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { deskOf, freezeDice, loadDesk } from '../../src/football/store/desk';
import { loadTonight } from '../../src/football/store/hooks';
import { scoutLevel } from '../../src/football/store/paused';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { startCupRun } from '../../src/football/cup/store';
import { unspentResearch } from '../../src/football/desk/rules';
import type { Spend } from '../../src/football/desk/types';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const noon = (d: string) => atOn(d, 12 * 60);
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-desk-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 20; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
  await db.fbSave.update('save', { switch2b: { on: '2026-10-12' } });
  // The 10th plays at 4 am on the 11th, so the 11th is the desk's day.
  await playDue(noon('2026-10-11'));
});

async function desk(date = '2026-10-11') {
  const t = (await loadTonight(date))!;
  return { t, m: await loadDesk(t) };
}

describe('the desk through the store', () => {
  it('hands over dice made from yesterday, and freezes them once seen', async () => {
    const { m } = await desk();
    expect(m.dice.length).toBeGreaterThan(0);
    expect(m.dice.find((d) => d.axis === 'Pace')?.reason).toBe('9,900 steps');
    await freezeDice(m.date, m.dice);
    await patchDay('2026-10-10', { steps: 20000 });
    expect((await desk()).m.dice).toEqual(m.dice);
  });

  it('reads a saved Watch spend as scouting and removes its die from the tray', async () => {
    const { t, m } = await desk();
    const d = m.dice[0];
    const opp = t.fixture!.opp;
    const spend: Spend = { id: m.date, day: m.date, axis: d.axis, value: d.value, job: 'watch',
      effects: [{ kind: 'watch', club: opp, level: 'full' }] };
    await db.fbSave.update('save', { desk: { ...m.desk, spends: [spend] } });
    expect(scoutLevel(await db.fbSave.get('save') ?? t.save, opp)).toBe('full');
    expect((await desk()).m.left).toHaveLength(m.dice.length - 1);
  });

  it('folds a saved column and unused dice after a pre-switch day closes', async () => {
    const { m } = await desk();
    const d = m.dice[0];
    const line = { kind: 'column', line: 'saved-column', text: 'Keep the quay loud.' } as const;
    const spend: Spend = { id: m.date, day: m.date, axis: d.axis, value: d.value, job: 'column', effects: [line] };
    await db.fbSave.update('save', { desk: { ...m.desk, spends: [spend], dice: { [m.date]: m.dice } } });
    await closeDay(m.date, true, noon(m.date));
    expect((await desk()).m.shut).toBe(true);
    await playDue(noon(addDays(m.date, 1)));
    const save = (await db.fbSave.get('save'))!;
    const gain = save.tree!.gains.filter((g) => g.why === 'desk' && g.on === m.date);
    expect(gain.reduce((t, g) => t + g.n, 0)).toBe(unspentResearch(m.dice.length - 1));
    const news = await db.fbNews.where('date').equals(addDays(m.date, 1)).toArray();
    expect(news.some((x) => x.text.includes(line.text))).toBe(true);
  });

  it('a saved course pass still counts toward a cup run’s Eye', async () => {
    const { m } = await desk();
    const course = { spend: 'old-course', on: m.date, answers: ['a', 'a', 'a', null, null], right: 3, passed: true };
    await db.fbSave.update('save', { desk: { ...deskOf(await db.fbSave.get('save')), courses: [course] } });
    await playDue(noon(addDays(m.date, 2)));
    expect(deskOf(await db.fbSave.get('save')).courses).toEqual([course]);
    const run = await startCupRun(1, noon(addDays(m.date, 2)));
    expect(run.run.eye).toBe(1);
  });

  it('the owner’s question table remains in backups', () => {
    expect(TABLES).toContain('deskQuestions');
  });
});

describe('a deal that falls through frees its target (football revamp, task 3)', () => {
  it('deal-fell is recorded by the fold, and leadTaken ignores the fallen deal', async () => {
    const { emptyEngine } = await import('../../src/football/tree/types');
    const { deskFold } = await import('../../src/football/desk/fold');
    const { leadTaken, } = await import('../../src/football/desk/jobs/leads');
    const { talkList } = await import('../../src/football/desk/jobs/negotiate');
    const { marketViewOf, relationSourceOf } = await import('../../src/football/store/market');
    const KEY = 'c1:doku', DAY = '2026-10-12';
    const round = { kind: 'talk' as const, talk: KEY, n: 1, round: 1, reply: 'agree' as const, pct: 100, hit: true, terms: { kind: 'loan' as const, days: 7, fee: 0.3, promise: true }, mood: 2, end: 'deal' as const };
    const save0 = (await db.fbSave.get('save'))!;
    const desk = {
      dice: {}, clocks: [], courses: [],
      spends: [
        { id: '2026-10-11:Rest', day: '2026-10-11', axis: 'Rest', value: 6, job: 'scout', effects: [{ kind: 'lead', club: 'c1', loan: 'doku' }] },
        { id: `${DAY}:Pace`, day: DAY, axis: 'Pace', value: 4, job: 'negotiate', effects: [round, { kind: 'deal', talk: KEY, n: 1, club: 'c1', loan: 'doku', days: 7, fee: 0.3, promise: true }] },
      ],
    } as never as NonNullable<typeof save0.desk>;
    const save = { ...save0, desk, budget: 1 };
    const rel = relationSourceOf(save, []);
    const viewOf = (s: typeof save, date: string) => ({ date, market: marketViewOf(s, date, undefined, rel), clocks: [] }) as never;
    // Before the fold the deal stands: the target is taken.
    expect(leadTaken(viewOf(save, '2026-10-14'), KEY)).toBe(true);
    const w = { eng: emptyEngine(), squad: [], bundles: new Map(), needs: () => undefined, news: [] as { id: string; date: string; kind: string; text: string }[], club: { budget: 0.1, loans: [], offers: [], sponsors: [], season: 1, phase: 'season' as const } };
    deskFold(desk, DAY, [], w);
    expect(w.news.some((n) => /falls through/.test(n.text))).toBe(true);
    expect(desk.spends[1].effects.some((e) => e.kind === 'deal-fell' && e.talk === KEY && e.n === 1)).toBe(true);
    const after = viewOf({ ...save, desk }, '2026-10-20');
    expect(leadTaken(after, KEY)).toBe(false);
    expect(talkList(after).map((c) => c.talk)).toContain(KEY);
  });
});
