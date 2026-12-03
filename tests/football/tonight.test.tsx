import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { CLUBS } from '../../src/football/data/load';
import { loadTonight } from '../../src/football/store/hooks';
import { kickOffDone as kickOff } from './helpers/matchday';
import { foundClub } from '../../src/football/store/save';
import { TonightView } from '../../src/screens/football/Tonight';
import type { Tonight as TonightData } from '../../src/football/store/hooks';

/** A pending moment (opening night) shows alone on Tonight (look pass L4); clear it to see the rest. */
const calm = (t: TonightData): TonightData => ({ ...t, save: { ...t.save, openings: [] } });


// The pledge panel reads the days live, which a static render never sees; this stands one in for the test that needs it.
const pledged = vi.hoisted(() => ({ on: false }));
vi.mock('../../src/db/hooks', async (orig) => {
  const m = await orig<typeof import('../../src/db/hooks')>();
  return { ...m, useAllDays: () => (pledged.on ? [{ date: '2026-11-06', pledge: { at: null } }] : m.useAllDays()) };
});

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-tonight-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-06', { shirt: 'H1', crest: 'a' });
});

describe('Tonight', () => {
  it('shows the matchday, both clubs and the six axes with values', async () => {
    const t = (await loadTonight('2026-11-06'))!;
    expect(t.fixture?.comp).toBe('league');
    const out = html(<TonightView t={t} />);
    expect(out).toMatch(/Matchday 1\b|Day 1 of 42/);
    expect(out).toContain('Brabo United');
    expect(out).toContain(t.opp!.name);
    // with no history every axis is "no data", said in words (the radar left Tonight with the f14 hero)
    for (const a of ['Pace', 'Power', 'Fuel', 'Rest', 'Routine', 'Shape']) expect(out).toContain(a);
    expect(out).toContain('no data');
  });

  describe('the ad-board band', () => {
    const night = async (fx: Record<string, unknown> = {}, moved = true) => {
      const t = (await loadTonight('2026-11-06'))!;
      const sponsors = [{ brand: 'Bandbrand', what: 'x', risk: 'stable', slot: 'shirt', perSeason: 2, seasons: 2, line: '', since: t.save.season }];
      return calm({ ...t, fixture: { ...t.fixture!, braboHome: true, ...fx } as typeof t.fixture, save: { ...t.save, moved, sponsors } as typeof t.save });
    };
    it('a home league night at Kaai 42 shows the band', async () => {
      expect(html(<TonightView t={await night()} />)).toContain('class="adb"');
    });
    it('a continental home leg, a placeholder with no opponent, or not yet moved: no band', async () => {
      expect(html(<TonightView t={await night({ comp: 'continental' })} />)).not.toContain('class="adb"');
      expect(html(<TonightView t={await night({ opp: '' })} />)).not.toContain('class="adb"');
      expect(html(<TonightView t={await night({}, false)} />)).not.toContain('class="adb"');
    });
  });

  it('notes a hidden ability for an unmet club', async () => {
    const t = (await loadTonight('2026-11-06'))!;
    const quirky = CLUBS.find((c) => c.kind === 'quirky' && c.hidden)!;
    const out = html(<TonightView t={{ ...t, opp: quirky, known: quirky.known, hiddenNote: true, fixture: { ...t.fixture!, opp: quirky.id } }} />);
    expect(out).toContain('One ability, found out after you first play them');
    expect(out).toContain(quirky.name);
    const met = html(<TonightView t={{ ...t, opp: quirky, known: quirky.known, hiddenNote: false }} />);
    expect(met).not.toContain('found out after');
  });

  it('after the match it shows the result card', async () => {
    await kickOff('2026-11-06');
    const t = (await loadTonight('2026-11-06'))!;
    expect(t.played).toHaveLength(1);
    const out = html(<TonightView t={calm(t)} />);
    expect(out).toContain('Full time');
    expect(out).toContain('Watch the match');
    expect(out).toMatch(/\d–\d/);
  });

  it('returns null before the club is founded', async () => {
    setDatabase(new HealthDB(`fb-tonight-empty-${++n}`));
    await db.open();
    expect(await loadTonight('2026-11-06')).toBeNull();
  });

  it('holds the painting until rings and built stages are in: the shell shows, no painting image', async () => {
    const t = (await loadTonight('2026-11-06'))!;
    const out = html(<TonightView t={calm({ ...t, save: { ...t.save, moved: true } })} />);
    expect(out).toContain('lth-painted');
    expect(out).not.toMatch(/<img[^>]*class="painting/);
    expect(out).not.toContain('lth-stand');
  });

  it('a night with no match still shows the lights-out pledge', async () => {
    pledged.on = true;
    try {
      const t = (await loadTonight('2026-11-06'))!;
      const out = html(<TonightView t={calm({ ...t, fixture: null, opp: null } as unknown as TonightData)} />);
      expect(out).toContain('Lights-out pledge');
    } finally { pledged.on = false; }
  });
});
