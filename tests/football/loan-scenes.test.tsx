import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { LoanFarewellView, LoanMomentView } from '../../src/screens/football/world/WorldScreens';
import { LOANS } from '../../src/football/content/loans';
import { farewellsFor, loadWorld, seeFarewell } from '../../src/football/store/globeActions';
import { foundClub } from '../../src/football/store/save';
import { loanScene } from '../../src/football/art/cardArt';
import { emptyGlobe } from '../../src/football/globe/types';
import type { LoanStay } from '../../src/football/globe/types';

const noon = (d: string) => new Date(`${d}T12:00:00`).getTime();
const icon = LOANS.find((l) => l.tier === 'icon' && l.unit === 'Pace')!;
const gold = LOANS.find((l) => l.tier === 'gold')!;
const stay = (key: string, l: typeof icon, until: string): LoanStay => ({ key, loan: l.id, unit: l.unit, tier: l.tier, from: until, until, apps: [], goals: 0 });
const noop = () => {};

describe('icon loan scenes', () => {
  it('an icon loan opens on its arrival painting and the Pace kicker', () => {
    const out = html(<LoanMomentView def={icon} days={7} done={noop} />);
    expect(loanScene('Pace', 'arrive')).toBeTruthy();
    expect(out).toContain('cp-scene');
    expect(out).toContain('fb-loan-arrive-pace');
    expect(out).toContain('On loan · Pace');
    expect(out).toContain(icon.arrival.replace(/'/g, '&#x27;'));
    expect(out).toContain('Carry on');
    expect(out).toContain('Signature move');
  });
  it('a gold loan keeps the card page', () => {
    const out = html(<LoanMomentView def={gold} days={7} done={noop} />);
    expect(out).not.toContain('cp-scene');
    expect(out).toContain('On loan · 7 days');
  });
  it('the farewell scene says Seven days, done and offers Carry on', () => {
    const out = html(<LoanFarewellView def={icon} done={noop} />);
    expect(out).toContain('fb-loan-bye-pace');
    expect(out).toContain('Seven days, done');
    expect(out).toContain('Carry on');
  });
});

describe('farewells', () => {
  const today = '2031-04-20';
  const stays = [stay('a', icon, '2031-04-19'), stay('t', icon, today), stay('g', gold, '2031-04-19'), stay('s', icon, '2031-04-18'), stay('old', icon, '2031-03-31')];
  it('lists a loan that left yesterday, not one leaving today, not gold, not seen, not 20 days gone', () => {
    const got = farewellsFor(stays, { seenLoans: [], seenFarewells: ['s'] }, today).map((s) => s.key);
    expect(got).toEqual(['a']);
  });

  let n = 0;
  beforeEach(async () => {
    setDatabase(new HealthDB(`loan-scenes-${++n}`));
    await db.open();
    await foundClub('2031-04-01', { shirt: 'H1', crest: 'a' });
    const s = (await db.fbSave.get('save'))!;
    await db.fbSave.put({ ...s, globe: { ...emptyGlobe(), loans: stays } });
  });
  it('the world view holds it until seeFarewell, which keeps the last 40', async () => {
    const before = await loadWorld(noon(today));
    expect(before!.farewells.map((s) => s.key).sort()).toEqual(['a', 's']);
    await seeFarewell('a');
    expect((await loadWorld(noon(today)))!.farewells.map((s) => s.key)).toEqual(['s']);
    for (let i = 0; i < 45; i++) await seeFarewell(`k${i}`);
    expect((await db.fbSave.get('save'))!.globeUser!.seenFarewells).toHaveLength(40);
  });
});
