// Phase 3, task 6: the frozen call, through the real live path (LivePlay), and what follows a pick.
import './helpers/legacyWorld1';
import { headOf } from '../../src/football/store/waiting';
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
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
  const p = { ...headOf(s)!, input: { ...headOf(s)!.input, seed }, picks };
  return { s, p };
}

describe('the frozen call (board 11)', () => {
  it('freezes on the painting: colour drained, the player ringed, the three options', async () => {
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).toContain('data-art="fb-live-call-freeze"');
    expect(out).toContain('cf-drain');
    expect(out).toContain('cf-ring');
    expect(out.match(/class="mx-slab"/g)).toHaveLength(3);
    expect(out).toContain('Keep the ball');
  });

  it('renders the tactic option in the same frozen call', async () => {
    const { s, p } = await waiting(6);
    const save = { ...s, switch2b: { on: p.date }, tactics: { [p.date]: 'press' as const } };
    const out = html(<LivePlay p={p} save={save} onEnd={() => {}} />);
    expect(out).toContain('cf-ring');
    expect(out).toContain('<b>Win it high</b>');
    expect(out).toContain('<b>Shoot</b>');
    expect(out).toContain('<b>Keep the ball</b>');
  });

  it('the ring lives inside the plate’s own box, not on viewport coordinates', async () => {
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    const plate = /<div class="cf-plate"[^>]*>(.*?)<\/div>/.exec(out)?.[1] ?? '';
    expect(plate).toContain('cf-img cf-drain');
    expect(plate).toContain('<svg class="cf-ring" viewBox="0 0 90 160"');
    expect(out).not.toMatch(/<div class="cf-back"[^>]*>\s*<svg/);
    const css = readFileSync('src/styles/goal-recipe.css', 'utf8');
    expect(css).toMatch(/\.cf-back[^}]*container-type: size/);
    expect(css).toMatch(/\.cf-plate \{[^}]*cqw/);
  });

  it('with no painting it is today’s CallView, unchanged', async () => {
    art.off = true;
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).not.toMatch(/cf-|fb-live-call-freeze/);
    expect(out).toContain('mx-call');
    expect(out.match(/class="mx-slab"/g)).toHaveLength(3);
    // The O44 shapes on the pitch stand in the frame: a solid shape for the safer run, a dashed one for the long shot.
    expect(out).toContain('ms-callpitch');
    expect(out).toMatch(/solid shape \d+%/);
    expect(out).toMatch(/dashed shape \d+%/);
  });
});

describe('what follows a pick', () => {
  const ev = (extra: object) => ({ minute: 34, side: 'atk', type: 'Tap-in', mods: [], values: {}, reach: 1, pct: 40, land: [0, 0], ok: true, glDist: null, kept: false, ...extra }) as never;

  it('a pick that comes good plays the goal from the dark', async () => {
    const { s, p } = await waiting(6);
    const out = html(<GoalView c={ev({})} p={p} save={{ ...s, moved: true } as never} score={[1, 0]} mine={[34]} built={['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof']} onOn={() => {}} />);
    expect(out).toContain('class="mx-goal us"');
  });

  it('a miss plays on with no recipe', async () => {
    const { s, p } = await waiting(10, ['take']);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out).toContain('lt-stadium');
    expect(out).not.toContain('class="mx-goal');
    expect(out).not.toContain('cf-drain');
  });
});

describe('the call without a frozen painting keeps its shape keys', () => {
  it('each slab carries its shape key and the line says what the shapes are', async () => {
    art.off = true;
    const { s, p } = await waiting(6);
    const out = html(<LivePlay p={p} save={s} onEnd={() => {}} />);
    expect(out.match(/<button[^>]*class="mx-slab"[^>]*><b[^>]*>(?:<svg class="ms-key")/g)).toHaveLength(3);
    expect(out).toContain('The shapes are your chances');
  });
});
