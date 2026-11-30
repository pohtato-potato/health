import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { launchOptions } from '../../src/football/kits';
import { loadClub } from '../../src/football/store/club';
import { foundClub } from '../../src/football/store/save';
import { KitsView } from '../../src/screens/football/club/Kits';

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-kitpaint-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-01', { shirt: 'A1', crest: 'a' });
});

describe('Painted kits', () => {
  it('the wall paints the founding shirt in the studio and keeps the drawn away kit', async () => {
    await db.fbSave.update('save', { kits: [{ season: 1, slot: 'home', id: 'FIRST:A1' }, { season: 1, slot: 'away', id: 'A1' }] });
    const out = html(<KitsView c={(await loadClub())!} />);
    expect(out).not.toContain('kn-launch-lead');
    expect(out).toContain('fb-kit-home-studio');
    expect(out).not.toContain('fb-kit-home-quay');
    expect(out.match(/-studio\.webp/g)).toHaveLength(1); // only the home shirt is painted
    expect(out).toContain('<svg'); // the away kit stays drawn
  });
  it('at launch the quay painting leads the panel and the picker paints designs that have one', async () => {
    await db.fbSave.update('save', { phase: 'event' });
    const c = (await loadClub())!;
    const out = html(<KitsView c={c} />);
    const opts = launchOptions('home', c.save.season + 1, 0, false);
    expect(opts).toContain('H3');
    expect(out).toContain('fb-kit-pinstripe-studio');
    // the lead picture is the quay shoot of the shirt now being worn
    expect(out).toMatch(/kn-launch-lead[^>]*>[^]*fb-kit-home-quay/);
    expect(out.indexOf('fb-kit-home-quay')).toBeLessThan(out.indexOf('kn-kitopt'));
  });
});
