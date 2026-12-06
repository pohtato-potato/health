import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { LEAGUE } from '../../src/football/data/load';
import { JOBS } from '../../src/football/desk/jobs';
import { spendDie, spendSeed } from '../../src/football/desk/spend';
import { emptyDesk, type DeskView, type Die } from '../../src/football/desk/types';
import { openingLoan, openingSponsor, pushOdds, type TalkRound } from '../../src/football/market/market';
import { GOOD_WEEK, hasGoodWeek, lapseTalks, openSponsorOffers, optionsFor, sponsorRound, sponsorTalk, talkCtx, tapRound } from '../../src/football/market/talks';
import type { Offer } from '../../src/football/money';
import { hashSeed, rng } from '../../src/football/rng';
import { loadSponsorRound, marketViewOf, noteSponsorOffersSeen, relationSourceOf, tapSponsorReply } from '../../src/football/store/market';
import { playDue, type World } from '../../src/football/store/play';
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
  id: 'save', world: 2, season: 3, phase: 'season', founded: '2026-11-01', switch2a: { on: ON }, offers: [o], budget: 1,
} as FbSave);
const switchWorld = (save: FbSave): World => {
  const rows: Pick<World, 'people' | 'worldMatches' | 'stories' | 'chat' | 'chatUsed'> = {
    people: new Map(), worldMatches: [], stories: [], chat: [], chatUsed: [],
  };
  return { save, season: { tierOf: {} }, bundles: new Map(), ...rows } as World;
};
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
    const scores = new Map([[-8, 20], [-7, 10], [-6, 10], [-5, 10], [-3, 10], [-1, 10], [0, 20]].map(([i, score]) => [addDays(ON, i), score]));
    expect(hasGoodWeek(ON, (date) => scores.get(date))).toBe(true);
    scores.set(addDays(ON, -7), 9);
    expect(hasGoodWeek(ON, (date) => scores.get(date))).toBe(false);
    const odds = { opinion: 0, mood: 2, fails: 0, studied: 0 };
    const plain = pushOdds('more', { ...odds, goodWeek: false });
    expect(pushOdds('more', { ...odds, goodWeek: true })).toEqual({ pct: plain.pct + 10, edges: [{ why: 'A good week', d: 10 }] });
  });

  it('I2 skips the edge for raw score fives and uses the day as a whole', async () => {
    setDatabase(new HealthDB('fb-sponsor-light-week'));
    await foundClub(addDays(ON, -8), { shirt: 'H1', crest: 'a' });
    const dice: Record<string, Die[]> = Object.fromEntries(Array.from({ length: 7 }, (_, i): [string, Die[]] => [addDays(ON, -i), [
      { axis: 'Pace', value: 6, score: 17, reason: 'Test steps' },
      { axis: 'Fuel', value: 1, score: 2, reason: 'Test meals' },
      { axis: 'Rest', value: 2, score: 5, reason: 'Test sleep' },
    ]]));
    await db.fbSave.update('save', { offers: [offer], switch2a: { on: ON }, desk: { ...emptyDesk(), dice } });
    const shown = await loadSponsorRound(key, ON);
    expect(shown?.options.find((o) => o.reply === 'bonus')?.edges).not.toContainEqual({ why: 'A good week', d: 10 });
    expect(hasGoodWeek(ON, () => 5)).toBe(false);
  });

  it('I3 stamps an unstamped offer first seen well after the switch and gives it seven days', async () => {
    const day = addDays(ON, 12);
    setDatabase(new HealthDB('fb-sponsor-late-arrival'));
    await foundClub(ON, { shirt: 'H1', crest: 'a' });
    await db.fbSave.update('save', { offers: [offer], switch2a: { on: ON }, lastPlayed: addDays(day, -1) });
    expect(await loadSponsorRound(key, day)).toBeDefined();
    expect(lapseTalks((await db.fbSave.get('save'))!, day)).toEqual([]);
    await noteSponsorOffersSeen(day);
    expect((await loadSponsorRound(key, day))?.offer.openedOn).toBe(day);
    const save = (await db.fbSave.get('save'))!;
    expect(lapseTalks(save, addDays(day, 6))).toEqual([]);
    expect(lapseTalks(save, addDays(day, 7))).toHaveLength(1);
  });

  it('M6 keeps a Desk walk-out ended and starts new talks from opinion', () => {
    const s = saveWith();
    delete s.switch2a;
    s.desk = { ...emptyDesk(), spends: [{ id: 'old-walk', day: addDays(ON, -1), axis: 'Pace', value: 3,
      job: 'negotiate', effects: [row(2, { end: 'walked', mood: 0 }).e] }] };
    switchTo2a(switchWorld(s), ON);
    expect(sponsorRound(s, key, ON)).toBeUndefined();
    expect(s.walkedOut?.[s.season]).toContain(offer.brand);
    const fresh = sponsorRound(saveWith(), key, ON, { opinion: 100, goodWeek: false });
    expect(fresh?.state.mood).toBeGreaterThan(sponsorRound(saveWith(), key, ON)?.state.mood ?? Infinity);
  });

  it('M7 pays the signing advance and records the signing moment with the negotiated terms', () => {
    const s = saveWith();
    s.phase = 'event';
    s.offers!.push({ ...offer, slot: 'partner' });
    s.talks = [row(1, { hit: true, terms: { ...openingSponsor(offer), perSeason: 0.4, bonus: 0.1 } })];
    tapRound(s, key, 'agree', ON);
    // A World 2 season scales the quarter-season advance by two thirds before rounding.
    expect(s.budget).toBe(1.167);
    expect(s.sponsors).toMatchObject([{ brand: offer.brand, perSeason: 0.4, since: 4, advance: { season: 4, amount: 0.067 } }]);
    expect(s.signed).toMatchObject({ brand: offer.brand, perSeason: 0.4, since: 4, advance: 0.067 });
    expect(s.offers).toEqual([]);
  });

  it('M12 generates offers for next season even from brands blocked in the ending season', async () => {
    setDatabase(new HealthDB('fb-sponsor-next-season'));
    await foundClub(addDays(ON, -1), { shirt: 'H1', crest: 'a' });
    const brands = (LEAGUE.sponsors as { name: string }[]).map((s) => s.name);
    await db.fbSave.update('save', { switch2a: { on: ON }, lastPlayed: addDays(ON, -1),
      seasonOver: addDays(ON, -1), walkedOut: { 1: brands } });
    await playDue(atOn(addDays(ON, 1), 240));
    const s = (await db.fbSave.get('save'))!;
    expect(s.phase).toBe('event');
    expect(s.offers?.some((o) => brands.includes(o.brand))).toBe(true);
    expect(openSponsorOffers(s, addDays(ON, 1)).some((o) => brands.includes(o.brand))).toBe(true);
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
    const s = saveWith({ ...offer, openedOn: ON });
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
    switchTo2a(switchWorld(s), ON);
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
