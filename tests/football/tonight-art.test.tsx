// Football › Tonight, art-led (spec 5): the colour roles, the hero's ground and where crests sit.
import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { CLUBS } from '../../src/football/data/load';
import { loadTonight } from '../../src/football/store/hooks';
import { foundClub } from '../../src/football/store/save';
import { tonightArt } from '../../src/football/art/tonightArt';
import { TonightView } from '../../src/screens/football/Tonight';
import type { Tonight as TonightData } from '../../src/football/store/hooks';
import { AXES } from '../../src/football/types';
import { AXIS_INK } from '../../src/ui/inks';

const calm = (t: TonightData): TonightData => ({ ...t, save: { ...t.save, openings: [] } });

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-tonight-art-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

const logged = async (): Promise<TonightData> => {
  const t = (await loadTonight('2026-11-06'))!;
  return calm({ ...t, flags: {}, liveValues: { Pace: 15, Power: 13, Fuel: 14, Rest: 12, Routine: 18, Shape: 20 } });
};

describe('Tonight: your shape', () => {
  it('shows the six axis paintings, each figure in its axis ink', async () => {
    const out = html(<TonightView t={await logged()} />);
    for (const a of AXES) {
      expect(out, a).toContain(`fb-season-axis-${a.toLowerCase()}.webp`);
      expect(out, a).toContain(`<b class="fig" style="color:${AXIS_INK[a]}">`);
    }
    expect(out).toMatch(/<span class="tn-ax-n">Pace<\/span><b class="fig" style="color:#8fdcb6">15<\/b>/);
    expect(out).toMatch(/<span class="tn-ax-n">Shape<\/span><b class="fig" style="color:#d9e8f3">20<\/b>/);
    expect(out).toContain('all six logged');
  });

  it('an unlogged axis says "not logged" in place of the figure, and keeps the line about how it plays', async () => {
    const t = await logged();
    const out = html(<TonightView t={{ ...t, flags: { Pace: 'not-logged' } }} />);
    expect(out).toContain('<small class="tn-ax-w">not logged</small>');
    expect(out).not.toMatch(/tn-ax-n">Pace<\/span><b class="fig"/);
    expect(out).toContain('Pace isn’t logged yet.');
    expect(out).toContain('It plays low and wild until your steps are in.');
    expect(out).toContain('1 not logged');
  });

  it('an axis with no data says so, and the old line stays', async () => {
    const t = await logged();
    const out = html(<TonightView t={{ ...t, flags: { Fuel: 'no-data', Rest: 'no-data' } }} />);
    expect(out).toContain('<small class="tn-ax-w">no data</small>');
    expect(out).toContain('Fuel and Rest have no data yet.');
    expect(out).toContain('No data plays as an even 10.');
  });
});

describe('Tonight: the hero when there is no ground painting', () => {
  it('a home night before the club has moved has no painting by design', async () => {
    expect(tonightArt({ home: true, moved: false, done: [], oppId: 'x', comp: 'league', derby: false, closed: 4 })).toBeUndefined();
  });
  it('the hero shows the plain night ground with both crests, not an empty box or a later painting', async () => {
    const t = await logged();
    const out = html(<TonightView t={{ ...t, fixture: { ...t.fixture!, braboHome: true }, save: { ...t.save, moved: false } }} />);
    expect(out).toContain('lth-plain');
    expect(out).toContain('lth-nightsky');
    expect(out).not.toMatch(/<img[^>]*class="painting/);
    expect(out).not.toContain('lth-art');
    expect(out).toContain(t.opp!.name);
    expect((out.match(/class="lth-cr/g) ?? []).length).toBe(2);
  });
});

describe('Tonight: crests sit in the hero or on the crest plate', () => {
  it('their abilities are dark plates with the crest on the plate', async () => {
    const t = await logged();
    const quirky = CLUBS.find((c) => c.known.length > 0)!;
    const out = html(<TonightView t={{ ...t, opp: quirky, known: quirky.known, fixture: { ...t.fixture!, opp: quirky.id } }} />);
    expect(out).toContain('Their abilities');
    expect((out.match(/class="fb-art tn-ab-cr crest-ground"/g) ?? []).length).toBe(quirky.known.length);
  });

  it('every crest drawn on Tonight is in the hero or wears the crest plate', () => {
    const src = readFileSync('src/screens/football/Tonight.tsx', 'utf8');
    // Outside the hero's props, a crest is an <Art svg={clubCrestHtml(...)}> and carries crest-ground.
    const arts = [...src.matchAll(/<Art svg=\{clubCrestHtml[^>]*>/g)].map((m) => m[0]);
    expect(arts.length).toBeGreaterThan(0);
    for (const a of arts) expect(a).toContain('crest-ground');
    // No other crest is drawn on the page than the hero's props and those.
    const other = [...src.matchAll(/(clubCrestHtml|crestSvg)\(/g)].length;
    expect(other).toBeLessThanOrEqual(arts.length + 5);
  });

  it('the page below the hero is the plain ground, not the purple aurora', () => {
    const css = readFileSync('src/styles/tonight-art.css', 'utf8');
    expect(css).toMatch(/\.fb-au:has\(\.tn-page\) \{ background: var\(--ink\)/);
    expect(css).toMatch(/\.fb-au:has\(\.tn-page\) > \.fb-field \{ display: none/);
  });
});

describe('Tonight: figures are Big Shoulders', () => {
  const css = readFileSync('src/styles/tonight-art.css', 'utf8');
  it('no .fig rule in the Tonight stylesheets sets a different family', () => {
    for (const f of ['look-tonight.css', 'tonight-art.css']) {
      for (const m of readFileSync(`src/styles/${f}`, 'utf8').matchAll(/([^{}]*\.fig[^{}]*)\{([^}]*)\}/g)) {
        const fam = /font-family:\s*([^;]+)|font:[^;]*?(var\([^)]*\)|'[^']+'|"[^"]+")\s*(;|$)/.exec(m[2]);
        if (fam) expect((fam[1] ?? fam[2]).trim(), `${f}: ${m[1].trim()}`).toContain('var(--figure)');
      }
    }
  });
  it('the last rule outranks any bare-b rule on the page', () => {
    const last = css.slice(css.lastIndexOf('.lt-page.tn-page .fig'));
    expect(last).toContain('font-family: var(--figure)');
    expect(last).toContain('.lt-page.tn-page b.fig');
  });
  it('every figure on Tonight carries the .fig class', () => {
    const src = ['Tonight.tsx', 'TonightHero.tsx'].map((f) => readFileSync(`src/screens/football/${f}`, 'utf8')).join('\n');
    expect(src).not.toMatch(/<b>\{[a-zA-Z.[\]0-9]*(%|toFixed|Math\.round)/);
    expect(src).not.toContain('lth-board');
  });
});
