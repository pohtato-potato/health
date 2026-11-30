// The real live path (LivePlay): the way a chance is watched is picked through watchWay, and with no painting it is today's Pitch.
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { kickOff } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { LivePlay } from '../../src/screens/football/match/Live';

const art = vi.hoisted(() => ({ off: false }));
vi.mock('../../src/football/art/matchArt', async (orig) => {
  const m = await orig<typeof import('../../src/football/art/matchArt')>();
  return { ...m, liveArt: (k: Parameters<typeof m.liveArt>[0]) => (art.off ? undefined : m.liveArt(k)) };
});

let n = 0;
beforeEach(async () => {
  art.off = false;
  setDatabase(new HealthDB(`fb-swoop-live-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

/** The side tag's words say which chance is on: "They attack", "Your attack · long shot" or another attack. */
async function firstChance() {
  await kickOff('2026-11-06');
  const s = (await db.fbSave.get('save'))!;
  const out = html(<LivePlay p={s.paused!} save={s} onEnd={() => {}} />);
  const side = /ms-side-tag (atk|def)"/.exec(out)?.[1];
  const text = out.match(/ms-side-tag[^>]*>(.*?)<\/span>/)?.[1].replace(/<!-- -->/g, '') ?? '';
  return { out, side, text };
}

describe('LivePlay watches a chance through watchWay', () => {
  it('stages the chance with its painted way', async () => {
    const { out, side, text } = await firstChance();
    expect(side, 'the first thing on is a chance').toBeDefined();
    const way = side === 'def' ? 'their' : /long shot|from range/.test(text) ? 'pitch' : 'swoop';
    expect(out).toContain(`class="swoop swoop-${way}"`);
    expect(out).not.toContain('fb-pitch');
  });

  it('with no painting it is today’s screen', async () => {
    art.off = true;
    const { out } = await firstChance();
    expect(out).not.toContain('class="swoop ');
    expect(out).toContain('lt-stadium');
    expect(out).toMatch(/fb-pitch|fb-cam|fb-move|class="fb-/);
  });
});
