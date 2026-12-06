// Fix wave A: kick-off freezes the input (C3), the season's finals wait to be watched (C4), the stale second-tab finish (I4),
// the night's save keeps what the owner did meanwhile (I5).
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { patchDay, setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { armbandOf } from '../../src/football/story4/leaders';
import { seasonLength } from '../../src/football/calendar';
import { playMatch } from '../../src/football/engine';
import { worldOf } from '../../src/football/pyramid/shape';
import { SINCE_4AM } from '../../src/football/store/dependents';
import { matchGate, skipToLatest } from '../../src/football/store/matchGate';
import { pausedInput } from '../../src/football/store/paused';
import * as play from '../../src/football/store/play';
import { finishPaused, kickOff, recordLive, startWatching, tonightInput, waitingInput } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { headOf, waitingOf } from '../../src/football/store/waiting';

const T = { kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 };
let n = 0;
async function fresh(captain?: 'Pace') {
  setDatabase(new HealthDB(`fb-fixa-flow-${++n}`));
  await db.open();
  await setTargets(T, '2026-01-01');
  for (let i = 0; i < 40; i++) await patchDay(addDays('2026-10-01', i), { steps: 9000 + i * 100, sleep: { asleep: 1380, woke: 420 } });
  await foundClub('2026-10-10', { shirt: 'H1', crest: 'a', ...(captain ? { captain } : {}) });
}
const save = async () => (await db.fbSave.get('save'))!;
const list = async () => waitingOf(await save());

describe('C3: what is watched is what is stored', () => {
  beforeEach(() => fresh('Pace'));
  it('kick-off refreshes and freezes the input; a later change moves neither the live play nor the stored match', async () => {
    await kickOff('2026-10-11');
    const [first] = await list();
    await db.fbSave.put({ ...(await save()), morale: 2 }); // the match before lifted morale after set-up
    expect(first.input.pre.filter((m) => m.why === SINCE_4AM)).toEqual([]);
    const started = (await startWatching(first.id))!;
    expect(started.kicked).toBe(true);
    expect(started.input.pre.filter((m) => m.why === SINCE_4AM)).toEqual([{ axis: armbandOf(await save()), d: 1, why: SINCE_4AM, kind: 'ability' }]);
    const p = headOf(await save())!;
    const s = await save();
    const live = playMatch(pausedInput(p, s, { watch: false }));
    // the owner moves the armband and morale drops again while the match is open
    await db.fbSave.put({ ...s, morale: 0, captain: 'Rest' });
    const m = (await finishPaused({ how: 'watched', id: first.id }))!;
    expect(m.events.score).toEqual(live.score);
    expect(m.events.chances.length).toBe(live.chances.length);
  });
  it('a match that has not kicked off is still refreshed when it finishes', async () => {
    await kickOff('2026-10-11');
    const [first] = await list();
    await db.fbSave.put({ ...(await save()), morale: 2 });
    const input = (await waitingInput(first.id))!;
    const m = (await finishPaused({ how: 'assistant', id: first.id }))!;
    expect(m.events.score).toEqual(playMatch(input).score);
  });
});

describe('C4: the season’s last matches can be watched', () => {
  beforeEach(() => fresh());
  // Plays night by night to the last season day (breaks make the season longer than its days) and returns its date.
  const toLastDay = async () => {
    const s0 = await save();
    const len = seasonLength(worldOf((await db.fbSeasons.get(s0.season))!));
    let d = s0.founded;
    for (;; d = addDays(d, 1)) { await kickOff(d); const s = await save(); if (s.day > len || s.phase !== 'season') return d; }
  };
  it('the last day’s match waits; the next fold finishes it with the assistant and then the season ends', async () => {
    const last = await toLastDay();
    const s = await save();
    expect(s.phase).toBe('season');
    expect(s.seasonOver).toBe(last);
    const finals = waitingOf(s).filter((p) => p.date === last);
    expect(finals.length).toBeGreaterThan(0);
    expect(await db.fbMatches.where('date').equals(last).count()).toBe(0);
    // Tonight in the gap day still works
    expect(await tonightInput(addDays(last, 1))).toBeTruthy();
    await kickOff(addDays(last, 1));
    const after = await save();
    expect(after.phase).toBe('event');
    expect(after.seasonOver).toBeUndefined();
    for (const p of finals) expect((await db.fbMatches.get(p.id))?.ended).toBe('assistant');
    expect(after.notices?.some((x) => finals.some((p) => x.ids.includes(p.id)))).toBe(true);
  });
  it('a final the owner watched before the fold is not played again, and the season still ends', async () => {
    const last = await toLastDay();
    const finals = waitingOf(await save()).filter((p) => p.date === last);
    for (const p of finals) await finishPaused({ how: 'watched', id: p.id });
    expect((await save()).phase).toBe('season');
    await kickOff(addDays(last, 1));
    const after = await save();
    expect(after.phase).toBe('event');
    for (const p of finals) expect((await db.fbMatches.get(p.id))?.ended).toBe('watched');
    expect(after.notices?.some((x) => finals.some((p) => x.ids.includes(p.id)))).not.toBe(true);
  });
});

describe('I4: a finish names its match', () => {
  beforeEach(() => fresh());
  it('after another tab finished X, skip on X is a no-op that returns the stored X and leaves Y waiting', async () => {
    await kickOff('2026-10-11');
    const [x, y] = await list();
    await finishPaused({ how: 'assistant', id: x.id }); // the other tab
    const m = await matchGate.skip(x.id);
    expect(m?.id).toBe(x.id);
    expect((await list()).map((p) => p.id)).toEqual([y.id]);
    expect(await db.fbMatches.get(y.id)).toBeUndefined();
  });
  it('no screen finishes or skips without the id of the match on screen', () => {
    for (const f of ['src/screens/football/match/Live.tsx', 'src/screens/football/match/Waiting.tsx', 'src/screens/football/Parcel.tsx', 'src/screens/today/MatchToday.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/finishPaused\(\{ how: '[a-z]+' \}\)/);
      expect(src, f).not.toMatch(/matchGate\.skip\(\)/);
    }
  });
});

describe('I5: the night’s save keeps what the owner did while it ran', () => {
  beforeEach(() => fresh());
  it('a skip committed between the fold’s load and save is not undone, and the fold’s new match still lands', async () => {
    await kickOff('2026-10-11'); // two waiting: X (10th), Y (11th)
    const [x] = await list();
    const orig = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>;
    let fired = false;
    const spy = vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => {
      if (!fired && Array.isArray(a[1]) && (a[1] as unknown[]).includes(db.fbSeasons)) { fired = true; return finishPaused({ how: 'skipped', id: x.id }).then(() => orig(...a)); }
      return orig(...a);
    }) as never);
    await kickOff('2026-10-12');
    spy.mockRestore();
    expect(fired).toBe(true);
    const ids = (await list()).map((p) => p.id);
    expect(ids).not.toContain(x.id);
    expect(ids).toContain('2026-10-12:1');
    expect(await db.fbMatches.get(x.id)).toBeTruthy();
    const s = (await db.fbSeasons.get(1))!;
    expect(s.results[s.tierOf.bra].filter((r) => r.home === 'bra' || r.away === 'bra').length).toBeGreaterThanOrEqual(1);
  });
  it('a call made while the night saved is kept', async () => {
    await kickOff('2026-10-11');
    const [x] = await list();
    const orig = db.transaction.bind(db) as (...a: unknown[]) => Promise<unknown>;
    let fired = false;
    const spy = vi.spyOn(db, 'transaction').mockImplementation(((...a: unknown[]) => {
      if (!fired && Array.isArray(a[1]) && (a[1] as unknown[]).includes(db.fbSeasons)) { fired = true; return recordLive({ halfSeen: true }, x.id).then(() => orig(...a)); }
      return orig(...a);
    }) as never);
    await kickOff('2026-10-12');
    spy.mockRestore();
    expect((await list()).find((p) => p.id === x.id)?.halfSeen).toBe(true);
  });
});

describe('Minor 5: skip to the latest', () => {
  beforeEach(() => fresh());
  it('finishes all but the newest, oldest first, in one save', async () => {
    await kickOff('2026-10-13');
    const ids = (await list()).map((p) => p.id);
    expect(ids.length).toBe(5);
    const put = vi.spyOn(db.fbSave, 'put');
    await skipToLatest();
    expect(put).toHaveBeenCalledTimes(1);
    put.mockRestore();
    expect((await list()).map((p) => p.id)).toEqual([ids[4]]);
    const stored = (await db.fbMatches.toArray()).sort((a, b) => a.date.localeCompare(b.date));
    expect(stored.map((m) => m.id)).toEqual(ids.slice(0, 4));
    expect(stored.every((m) => m.ended === 'skipped' && m.watched)).toBe(true);
  });
});
void play;
