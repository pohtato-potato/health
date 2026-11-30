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
  const lead = (out: string) => out.match(/<div class="kn-launch-lead">(.*?)<\/div>/)?.[1] ?? '';
  it('at launch with nothing picked the lead is the first launch option that has a quay painting, ahead of the picker', async () => {
    await db.fbSave.update('save', { phase: 'event' });
    const c = (await loadClub())!;
    const out = html(<KitsView c={c} />);
    expect(launchOptions('home', c.save.season + 1, 0, false)).toContain('H3');
    expect(lead(out)).toContain('fb-kit-pinstripe-quay');
    expect(lead(out)).not.toContain('fb-kit-home-quay'); // the worn shirt does not lead
    expect(out.indexOf('kn-launch-lead')).toBeLessThan(out.indexOf('kn-kitopt'));
    expect(out).toContain('fb-kit-pinstripe-studio'); // the picker paints it too
    expect(out.match(/<svg/g)!.length).toBeGreaterThan(1); // the unpainted options stay drawn
  });
  it('a pick for next season takes over the lead', async () => {
    await db.fbSave.update('save', { phase: 'event', treeUser: { researched: [{ id: 's-kitman' }] } as never }); // opens the third slot
    let c = (await loadClub())!;
    expect(launchOptions('third', c.save.season + 1, 0, false)).toContain('T3');
    await db.fbSave.update('save', { kits: [...(c.save.kits ?? []), { season: c.save.season + 1, slot: 'third', id: 'T3' }] });
    c = (await loadClub())!;
    const out = html(<KitsView c={c} />);
    expect(lead(out)).toContain('fb-kit-purple-quay');
    expect(lead(out)).not.toContain('pinstripe');
  });
});
