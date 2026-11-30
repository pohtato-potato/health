// Phase 3, task 6: the frozen call, through the real live path (LivePlay), and what follows a pick.
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { GoalView, LivePlay } from '../../src/screens/football/match/Live';

const art = vi.hoisted(() => ({ off: false }));
vi.mock('../../src/football/art/matchArt', async (orig) => {
  const m = await orig<typeof import('../../src/football/art/matchArt')>();
  return { ...m, liveArt: (k: Parameters<typeof m.liveArt>[0]) => (art.off ? undefined : m.liveArt(k)) };
});

let n = 0;
beforeEach(async () => {
  art.off = false;
  setDatabase(new HealthDB(`fb-frozen-call-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

/** Seed 6 is a match whose very first stop is a call; seed 10 with a pick made goes on to a chance. */
async function waiting(seed: number, picks: ('take' | 'shoot' | 'keep')[] = []) {
  await kickOff('2026-11-06');
  const s = (await db.fbSave.get('save'))!;
  const p = { ...s.paused!, input: { ...s.paused!.input, seed }, picks };
  return { s, p };
}

describe('the frozen call (board 11)', () => {
  it('freezes on the painting: colour drained, the player ringed, the three options', async () => {
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).toContain('data-art="fb-live-call-freeze"');
    expect(out).toContain('cf-drain');
    expect(out).toContain('cf-ring');
    expect(out.match(/class="mt-opt lt-opt"/g)).toHaveLength(3);
    expect(out).toContain('Keep the ball');
  });

  it('with no painting it is today’s CallView, unchanged', async () => {
    art.off = true;
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).not.toMatch(/cf-|fb-live-call-freeze/);
    expect(out).toContain('md-callpage lt-call ms-call');
    expect(out.match(/class="mt-opt lt-opt"/g)).toHaveLength(3);
  });
});

describe('what follows a pick', () => {
  const ev = (extra: object) => ({ minute: 34, side: 'atk', type: 'Tap-in', mods: [], values: {}, reach: 1, pct: 40, land: [0, 0], ok: true, glDist: null, kept: false, ...extra }) as never;

  it('a pick that comes good plays the goal recipe', async () => {
    const { s, p } = await waiting(6);
    const out = html(<GoalView c={ev({})} p={p} save={{ ...s, moved: true } as never} score={[1, 0]} mine={[34]} built={['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof']} onOn={() => {}} />);
    expect(out).toContain('class="gr us');
  });

  it('a miss plays on with no recipe', async () => {
    const { s, p } = await waiting(10, ['take']);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).toContain('lt-stadium');
    expect(out).not.toContain('class="gr ');
    expect(out).not.toContain('cf-drain');
  });
});
