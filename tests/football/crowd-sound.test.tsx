// Task 7: the crowd as a meter (pure brightness from momentum) and the match sound button + save field.
import './helpers/legacyWorld1';
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { crowdGlow, crowdLevel, goalRamp, momentumOf } from '../../src/football/crowd';
import { kickOff } from '../../src/football/store/play';
import { foundClub, setFbSetting } from '../../src/football/store/save';
import { LivePlay } from '../../src/screens/football/match/Live';
import type { ChanceEvent } from '../../src/football/types';

const ch = (minute: number, side: 'atk' | 'def', ok: boolean): ChanceEvent => ({ minute, side, ok, kept: false } as ChanceEvent);

describe('the crowd as a meter', () => {
  it('brightness rises with momentum, strictly and within 0 to 1', () => {
    let prev = -1;
    for (let i = 0; i <= 20; i++) {
      const g = crowdGlow(i / 20);
      expect(g).toBeGreaterThan(prev);
      expect(g).toBeGreaterThanOrEqual(0);
      expect(g).toBeLessThanOrEqual(1);
      prev = g;
    }
    expect(crowdGlow(-3)).toBe(crowdGlow(0));
    expect(crowdGlow(9)).toBe(crowdGlow(1));
  });
  it('the crowd noise level rises with momentum too', () => {
    expect(crowdLevel(0.9)).toBeGreaterThan(crowdLevel(0.2));
  });
  it('after a goal the bed settles back to the crowd level for the current momentum', () => {
    for (const m of [0, 0.3, 0.5, 0.9, 1]) {
      for (const k of ['swell', 'groan'] as const) {
        const r = goalRamp(k, m);
        expect(r.rest).toBe(crowdLevel(m));
        expect(r.peak).toBeGreaterThanOrEqual(r.rest);
      }
    }
    expect(goalRamp('swell', 0.2).peak).toBeGreaterThan(goalRamp('groan', 0.2).peak);
  });
  it('momentum is the strip’s spells: pressing beats being pressed, and is neutral with nothing', () => {
    const ours = [ch(5, 'atk', false), ch(12, 'atk', true), ch(20, 'atk', false)];
    const theirs = [ch(5, 'def', true), ch(12, 'def', false), ch(20, 'def', true)];
    expect(momentumOf([], 90)).toBe(0.5);
    expect(momentumOf(ours, 24)).toBeGreaterThan(momentumOf([], 24));
    expect(momentumOf(theirs, 24)).toBeLessThan(momentumOf([], 24));
  });
});

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-crowd-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

describe('the live match', () => {
  it('shows the sound button (off by default) and the crowd glow, never touching audio', async () => {
    await kickOff('2026-11-06');
    const s = (await db.fbSave.get('save'))!;
    const out = html(<LivePlay p={headOf(s)!} save={s} onEnd={() => {}} />);
    expect(out).toContain('class="ms-sound"');
    expect(out).toContain('Sound off');
    expect(out).toContain('lt-crowd');
    expect(out).toMatch(/--m:[0-9.]+/);
  });
  it('a saved matchSound asks for a tap instead of starting by itself', async () => {
    await kickOff('2026-11-06');
    await setFbSetting('matchSound', true);
    const s = (await db.fbSave.get('save'))!;
    const out = html(<LivePlay p={headOf(s)!} save={s} onEnd={() => {}} />);
    expect(out).toContain('Tap for sound');
  });
  it('the save field round-trips, and an old save reads as off', async () => {
    expect((await db.fbSave.get('save'))!.matchSound).toBeUndefined();
    await setFbSetting('matchSound', true);
    expect((await db.fbSave.get('save'))!.matchSound).toBe(true);
    await setFbSetting('matchSound', false);
    expect((await db.fbSave.get('save'))!.matchSound).toBe(false);
  });
});
