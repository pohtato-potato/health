import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { gapOf, loadLeague } from '../../src/football/store/league';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { OWN } from '../../src/football/store/season';
import { Table } from '../../src/screens/football/league/Table';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-league-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-01', { shirt: 'A1', crest: 'a' });
  await playDue(new Date('2026-11-06T12:00:00').getTime());
});

describe('League table', () => {
  it('renders 12 rows with the tier colour, result-letter form and points; each row links to the club page', async () => {
    const l = (await loadLeague())!;
    const out = html(<Table tier={5} rows={l.tables[5]} />);
    expect(out).toContain('--t:var(--fb-t5)');
    const rows = out.match(/<li class="fb-trow[^"]*"/g)!;
    expect(rows).toHaveLength(12);
    expect(out.match(/href="#\/football\/club-page\?id=[^"]+"/g)).toHaveLength(12);
    expect(out.match(/class="fb-res c r-[WDL]"/g)!.length).toBeGreaterThan(12);
    expect(out.match(/class="fb-tpts">\d+/g)).toHaveLength(12);
  });

  it('cut lines sit after rows 2 and 6 and before row 10', async () => {
    const l = (await loadLeague())!;
    const out = html(<Table tier={4} rows={l.tables[4]} />);
    const items = [...out.matchAll(/<li class="(fb-trow|fb-cut)[^"]*"/g)].map((m) => m[1]);
    expect(items.indexOf('fb-cut')).toBe(2);
    const cuts = items.map((x, i) => (x === 'fb-cut' ? i : -1)).filter((i) => i >= 0);
    expect(cuts).toEqual([2, 7, 11]);
    expect(out).toContain('Top two go up');
    expect(out).toContain('3rd to 6th: playoffs');
    expect(out).toContain('Bottom three go down');
    const bottom = l.season.tierOf[OWN];
    const eight = html(<Table tier={bottom} rows={l.tables[bottom]} />);
    expect(eight).toContain('Bottom three swap out');
    const top = html(<Table tier={1} rows={l.tables[1]} />);
    expect(top).not.toContain('Top two go up');
    expect(top).toContain('Bottom three go down');
  });

  it('Brabo’s row is marked “You”', async () => {
    const l = (await loadLeague())!;
    const mine = l.season.tierOf[OWN];
    const out = html(<Table tier={mine} rows={l.tables[mine]} />);
    expect(out).toMatch(/fb-trow me[\s\S]*Brabo United<\/span><em>You<\/em>/);
  });
});

describe('Pyramid band gaps', () => {
  it('the gap reads up, even and down against the band', () => {
    expect(gapOf(73, 6).cls).toBe('gap-even');
    expect(gapOf(73, 1)).toEqual({ cls: 'gap-up', word: 'far above' });
    expect(gapOf(85, 6)).toEqual({ cls: 'gap-down', word: 'below you' });
  });
});
