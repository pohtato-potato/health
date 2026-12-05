import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays } from '../../src/domain/dates';
import { JOBS } from '../../src/football/desk/jobs';
import { spendDie, spendSeed } from '../../src/football/desk/spend';
import { emptyDesk, type DeskView, type Die } from '../../src/football/desk/types';
import { openingLoan, openingSponsor, pushOdds, type TalkRound } from '../../src/football/market/market';
import { GOOD_WEEK, hasGoodWeek, lapseTalks, openSponsorOffers, optionsFor, sponsorRound, sponsorTalk, talkCtx, tapRound } from '../../src/football/market/talks';
import type { Offer } from '../../src/football/money';
import { hashSeed, rng } from '../../src/football/rng';
import { loadSponsorRound, marketViewOf, relationSourceOf, tapSponsorReply } from '../../src/football/store/market';
import type { World } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { switchTo2a } from '../../src/football/store/switch2a';
import type { FbSave } from '../../src/football/store/tables';
import { DealsView } from '../../src/screens/football/club/Deals';
import { TalksView } from '../../src/screens/football/club/Talks';
import { fixture2a } from './fixture2a';

const ON = '2026-12-05';
const offer: Offer = { slot: 'shirt', brand: 'Lantern Bikes', what: 'Bikes', perSeason: 0.2, seasons: 1, risk: 'stable', line: 'A local name.' };
const key = sponsorTalk(offer.slot, offer.brand);
const saveWith = (o = offer): FbSave => ({
  id: 'save', season: 3, phase: 'season', founded: '2026-11-01', switch2a: { on: ON }, offers: [o], budget: 1,
} as FbSave);
const ctx = { goodWeek: true, opinion: 0 };
const row = (round: number, e: Partial<TalkRound> = {}) => ({
  day: ON,
  e: { kind: 'talk', talk: key, n: 1, round, reply: 'more', hit: false, pct: 50, terms: openingSponsor(offer), mood: 2 - round, ...e } as TalkRound,
});

describe('tapped sponsor talks', () => {
  it('draws against the shown percentage with the specified seed, over 1,000 talks', () => {
    let hits = 0;
    const pct = 60;
    for (let i = 0; i < 1000; i++) {
      const o = { ...offer, brand: `Sponsor ${i}` };
      const talk = sponsorTalk(o.slot, o.brand);
      const s = saveWith(o);
      const shown = sponsorRound(s, talk, ON, ctx)!.options.find((x) => x.reply === 'more')!;
      expect(shown.pct).toBe(pct);
      const { row: { e } } = tapRound(s, talk, 'more', ON, ctx);
      expect(e.pct).toBe(shown.pct);
      expect(e.hit).toBe(rng(hashSeed('talk', talk, '1', '1'))() * 100 < shown.pct);
      expect(tapRound(saveWith(o), talk, 'more', ON, ctx).row.e).toEqual(e);
      if (e.hit) hits++;
      else expect(e.terms).toEqual(openingSponsor(o));
      expect(sponsorRound(s, talk, ON, ctx)!.state.round).toBe(2);
    }
    expect(Math.abs(hits / 10 - pct)).toBeLessThanOrEqual(3);
  });

  it('counts five of the last seven days with at least four points for a +10 edge', () => {
    expect(GOOD_WEEK).toEqual({ days: 7, need: 5, score: 4 });
    const scores = new Map([[-8, 20], [-7, 4], [-6, 4], [-5, 4], [-3, 4], [-1, 4], [0, 20]].map(([i, score]) => [addDays(ON, i), score]));
    expect(hasGoodWeek(ON, (date) => scores.get(date))).toBe(true);
    scores.set(addDays(ON, -7), 3);
    expect(hasGoodWeek(ON, (date) => scores.get(date))).toBe(false);
    const odds = { opinion: 0, mood: 2, fails: 0, studied: 0 };
    const plain = pushOdds('more', { ...odds, goodWeek: false });
    expect(pushOdds('more', { ...odds, goodWeek: true })).toEqual({ pct: plain.pct + 10, edges: [{ why: 'A good week', d: 10 }] });
  });

  it('reaches round three after two misses and allows only accept or walk', () => {
    // Find an offer whose first push misses, then choose a round-two push that also misses.
    const brand = Array.from({ length: 100 }, (_, i) => `Sponsor ${i}`).find((b) => {
      const talk = sponsorTalk(offer.slot, b);
      return rng(hashSeed('talk', talk, '1', '1'))() >= 0.5 && rng(hashSeed('talk', talk, '1', '2'))() >= 0.22;
    })!;
    const talk = sponsorTalk(offer.slot, brand);
    const s = saveWith({ ...offer, brand });
    for (const round of [1, 2]) {
      expect(tapRound(s, talk, 'more', ON).row.e).toMatchObject({ round, hit: false, terms: openingSponsor(offer) });
    }
    expect(sponsorRound(s, talk, ON)!.options.map((x) => x.reply)).toEqual(['agree', 'walk']);
    expect(() => tapRound(s, talk, 'bonus', ON)).toThrow();
    expect(tapRound(s, talk, 'agree', ON).row.e.end).toBe('deal');
    expect(s.sponsors).toMatchObject([{ brand, perSeason: offer.perSeason }]);
  });

  it('walking away blocks the brand in every slot until next season', () => {
    const s = saveWith();
    expect(tapRound(s, key, 'walk', ON).row.e).toMatchObject({ reply: 'walk', end: 'walked' });
    expect(s.walkedOut?.[3]).toEqual([offer.brand]);
    s.offers = [{ ...offer, slot: 'kit' }];
    expect(openSponsorOffers(s, ON)).toEqual([]);
    s.season++;
    expect(openSponsorOffers(s, ON)).toEqual(s.offers);
  });

  it('opens on the switch date and lapses once after seven days', () => {
    const s = saveWith();
    expect(sponsorRound(s, key, addDays(ON, -1))).toBeUndefined();
    expect(lapseTalks(s, addDays(ON, 6))).toEqual([]);
    expect(lapseTalks(s, addDays(ON, 7))).toMatchObject([{ text: 'The Lantern Bikes offer lapsed.' }]);
    expect(s.offers).toEqual([]);
    expect(lapseTalks(s, addDays(ON, 8))).toEqual([]);
  });

  it('carries an open Desk talk into round two and excludes taken-back replies', () => {
    const s = saveWith();
    delete s.switch2a;
    const spend = (id: string, e: TalkRound) => ({ id, day: '2026-12-04', axis: 'Pace' as const, value: 3 as const, job: 'negotiate' as const, effects: [e] });
    s.desk = { ...emptyDesk(), spends: [spend('first', row(1).e), spend('second', row(2).e)], backs: ['second'] };
    switchTo2a({ save: s, season: { tierOf: {} }, bundles: new Map() } as World, ON);
    expect(s.talks).toHaveLength(1);
    expect(s.desk.spends).toHaveLength(2);
    expect(sponsorRound(s, key, ON)!.state).toMatchObject({ round: 2, fails: { more: 1 } });
  });

  it('reads logged habit scores and saves only one reply when the same round is tapped twice', async () => {
    setDatabase(new HealthDB('fb-sponsor-taps'));
    const { h, youth } = fixture2a(ON);
    await db.settings.put(h.settings);
    await db.days.bulkPut([...h.days.values(), ...Array.from({ length: 5 }, (_, i) => ({
      date: addDays(ON, -1 - i), steps: 18000,
    }))]);
    await db.sessions.bulkPut(h.sessions);
    await db.sets.bulkPut(h.sets);
    await foundClub(addDays(ON, -8), { shirt: 'H1', crest: 'a' });
    await db.fbSquad.clear();
    await db.fbSquad.bulkPut(youth);
    await db.fbSave.update('save', { offers: [offer], switch2a: { on: ON } });
    const shown = (await loadSponsorRound(key, ON))!;
    expect(shown.options.find((o) => o.reply === 'bonus')).toMatchObject({ pct: 55, edges: [{ why: 'A good week', d: 10 }] });
    const played = await Promise.all([tapSponsorReply(shown, 'bonus', ON), tapSponsorReply(shown, 'bonus', ON)]);
    expect(played.filter(Boolean)).toHaveLength(1);
    expect((await db.fbSave.get('save'))?.talks).toMatchObject([{ e: { talk: key, round: 1, pct: 55 } }]);
    expect((await loadSponsorRound(key, ON))?.state.round).toBe(2);
  });

  it('resumes a saved loan talk with the original die and deal effects', () => {
    const s = { ...saveWith(), rivals: [] };
    const loan = 'c1:doku';
    const day = addDays(ON, -1);
    const die: Die = { axis: 'Pace', value: 6, score: 17, reason: 'Test steps' };
    s.desk = { ...emptyDesk(), dice: { [ON]: [die] }, spends: [
      { id: 'lead', day, axis: 'Rest', value: 6, job: 'scout', effects: [{ kind: 'lead', club: 'c1', loan: 'doku' }] },
      { id: 'round', day, axis: 'Pace', value: 1, job: 'negotiate', effects: [
        row(1, { talk: loan, reply: 'fee', terms: openingLoan('gold', 6, 0), pct: 40 }).e,
      ] },
    ] };
    const v: DeskView = { date: ON, oppKnown: 'none', youth: [], projects: [], columnLines: [], questions: [], answered: [], spentToday: {}, clocks: [],
      market: marketViewOf(s, ON, undefined, relationSourceOf(s, [])) };
    const c = talkCtx(v, loan)!;
    expect(c.state.round).toBe(2);
    expect(JOBS.some((j) => j.id === 'negotiate')).toBe(false);
    expect(talkCtx(v, key)).toBeUndefined();
    const pct = optionsFor(v, c, die).find((o) => o.reply === 'days')!.pct;
    const target = `${loan}|days`;
    const push = spendDie(s.desk, v, die, 'negotiate', target);
    expect(push).toMatchObject({ spend: { risk: { pct, hit: rng(spendSeed(ON, die, 'negotiate', target))() * 100 < pct } } });
    const accept = spendDie(s.desk, v, die, 'negotiate', `${loan}|agree`);
    expect(accept).toMatchObject({ spend: { effects: [
      { kind: 'talk', round: 2, end: 'deal' }, { kind: 'deal', loan: 'doku' }, { kind: 'opinion', move: 'deal' },
    ] } });
  });
});

describe('sponsor talk screens', () => {
  it('lists an open offer on Deals and renders the first round percentages and edges', () => {
    const save = saveWith();
    const deals = renderToStaticMarkup(<DealsView c={{ save, today: ON, tier: 6, members: [], bench: [], matches: [] }} />);
    expect(deals).toContain('Lantern Bikes');
    const html = renderToStaticMarkup(<TalksView model={sponsorRound(save, key, ON, ctx)!} />);
    for (const copy of ['Round 1 of 3', 'Sign on these terms', 'Ask for more a season', '60%', '70%', '55%', 'A good week +10', 'Walk away']) {
      expect(html).toContain(copy);
    }
  });

  it('renders only the two replies in round three', () => {
    const save = saveWith();
    save.talks = [row(1), row(2)];
    const html = renderToStaticMarkup(<TalksView model={sponsorRound(save, key, ON)!} />);
    expect(html).toContain('Round 3 of 3');
    expect(html).toContain('Sign on these terms');
    expect(html).toContain('Walk away');
    expect(html.match(/<button/g)).toHaveLength(2);
  });
});
