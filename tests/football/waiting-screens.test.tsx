// Football revamp part 1, task 8: the screens for waiting matches (Tonight, Waiting, Live, Today, the parcel).
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { clubById } from '../../src/football/data/load';
import { loadTonight } from '../../src/football/store/hooks';
import { skipToLatest } from '../../src/football/store/matchGate';
import { clearNotices, foundClub } from '../../src/football/store/save';
import { kickOff } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { headOf, waitingOf } from '../../src/football/store/waiting';
import { ResultTile } from '../../src/screens/football/Parcel';
import { HalfView, PreKickOff } from '../../src/screens/football/match/Live';
import { clubName } from '../../src/screens/football/match/MatchBits';
import { WaitingMatch } from '../../src/screens/football/match/Waiting';
import { TonightView } from '../../src/screens/football/Tonight';
import { FootballCardView } from '../../src/screens/today/FootballCard';
import { MorningMatch, WaitingToday } from '../../src/screens/today/MatchToday';
import type { Tonight as TonightData } from '../../src/football/store/hooks';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
const calm = (t: TonightData): TonightData => ({ ...t, change: undefined, save: { ...t.save, openings: [], rivalMoments: [], awakeLog: [], crestPending: undefined } });
let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-waiting-screens-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a' });
});
const save = async () => (await db.fbSave.get('save'))!;
const oppName = (p: NonNullable<ReturnType<typeof headOf>>) => clubById(p.prep.oppId).name;

describe('Tonight with several matches waiting', () => {
  it('leads with the oldest, says how many wait and offers Skip to the latest; skipping leaves the newest', async () => {
    await kickOff('2026-10-12');
    const s = await save();
    expect(waitingOf(s)).toHaveLength(4);
    const t = (await loadTonight('2026-10-13'))!;
    const out = html(<TonightView t={calm(t)} />);
    expect(out).toContain('4 matches waiting');
    expect(out).toContain('Skip to the latest');
    expect(out).toContain(oppName(headOf(s)!));
    await skipToLatest();
    const after = await save();
    expect(waitingOf(after).map((p) => p.date)).toEqual(['2026-10-12']);
    const stored = await db.fbMatches.toArray();
    expect(stored).toHaveLength(3);
    expect(stored.every((m) => m.ended === 'skipped' && m.watched)).toBe(true);
    const t2 = (await loadTonight('2026-10-13'))!;
    const one = html(<TonightView t={calm(t2)} />);
    expect(one).not.toContain('Skip to the latest');
    expect(one).not.toContain('matches waiting');
  });
  it('a single waiting match has no Skip to the latest', async () => {
    await kickOff('2026-10-10');
    const t = (await loadTonight('2026-10-11'))!;
    const out = html(<TonightView t={calm(t)} />);
    expect(out).not.toContain('Skip to the latest');
  });
});

describe('the assistant played a match for you', () => {
  it('Tonight says so once, then the notice is cleared', async () => {
    await kickOff('2026-10-12');
    const [a, b] = waitingOf(await save());
    // The assistant played two matches: a cup tie and the league match the season needed.
    const mk = (id: string, comp: 'league' | 'bigcup', opp: string, round?: string) => ({ id, date: '2026-10-11', season: 1, day: 1, comp, round, home: OWN, away: opp, opp, score: [1, 0], result: 'W', watched: false, ended: 'assistant', values: a.prep.values }) as never;
    await db.fbMatches.bulkPut([mk('n1', 'bigcup', a.prep.oppId, 'The Big Cup, Last 16'), mk('n2', 'league', b.prep.oppId)]);
    await db.fbSave.put({ ...(await save()), notices: [{ kind: 'assistant-finished', ids: ['n1', 'n2'] }] });
    const t = (await loadTonight('2026-10-13'))!;
    const out = html(<TonightView t={calm(t)} />);
    expect(out).toContain(`The assistant played ${clubById(a.prep.oppId).name} so the cup draw could go ahead.`);
    expect(out).toContain(`The assistant played ${clubById(b.prep.oppId).name} so the season could end.`);
    await clearNotices();
    expect((await save()).notices).toBeUndefined();
    const again = html(<TonightView t={calm((await loadTonight('2026-10-13'))!)} />);
    expect(again).not.toContain('The assistant played');
  });
});

describe('a cup tie waiting as the head', () => {
  it('shows its competition on Tonight, Waiting and Live, with no league wording', async () => {
    await kickOff('2026-10-12');
    const s0 = await save();
    const cup = waitingOf(s0).find((p) => p.prep.comp !== 'league' && p.prep.comp !== 'friendly')!;
    expect(cup).toBeTruthy();
    const s = { ...s0, waiting: [cup], paused: undefined } as typeof s0;
    delete (s as { paused?: unknown }).paused;
    const t = (await loadTonight('2026-10-13'))!;
    const pre = html(<PreKickOff p={cup} save={s} onKickOff={() => {}} onSkip={() => {}} />);
    const wait = html(<WaitingMatch save={s} />);
    const tonight = html(<TonightView t={calm({ ...t, save: s })} />);
    for (const out of [pre, wait]) {
      expect(out).toContain(cup.prep.round!);
      expect(out).not.toMatch(/matchday|Division|League/);
    }
    expect(tonight).toContain(cup.prep.round!);
    expect(tonight).toContain(clubName(cup.prep.oppId));
    const live = html(<HalfView p={cup} save={s} chances={[]} score={[0, 0]} onGo={() => {}} />);
    expect(live).not.toMatch(/matchday|Division|League|Change the plan/);
  });
});

describe('Today and the parcel', () => {
  it('Today’s card and the parcel say a match is waiting to be watched, with crests and no score', async () => {
    await kickOff('2026-10-10');
    const s = await save();
    const p = headOf(s)!;
    const t = (await loadTonight('2026-10-11'))!;
    const card = html(<FootballCardView state="sealed" t={t} waiting={p} />);
    expect(card).toContain('waiting to be watched');
    expect(card).toContain('crest-ground');
    expect(card.replace(/<svg\b[\s\S]*?<\/svg>/g, '')).not.toMatch(/\d\s*[–-]\s*\d/);
    const today = html(<WaitingToday p={p} save={s} today="2026-10-11" more={2} />);
    expect(today).toMatch(/waiting to be watched/i);
    expect(today).toContain('crest-ground');
    expect(today).toContain('2 more matches wait');
    expect(today.replace(/<svg\b[\s\S]*?<\/svg>/g, '')).not.toMatch(/\d\s*[–-]\s*\d/);
    const parcel = html(<ResultTile waiting={p} save={s} onNext={() => {}} last={false} />);
    expect(parcel).toMatch(/waiting to be watched/i);
    expect(parcel).toContain('crest-ground');
    expect(parcel.replace(/<svg\b[\s\S]*?<\/svg>/g, '')).not.toMatch(/\d\s*[–-]\s*\d/);
    expect(MorningMatch).toBeTruthy();
  });
});
