import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import type { LoanStay } from '../../src/football/globe/types';
import { emptyGlobe } from '../../src/football/globe/types';
import { loanRound, tapLoanRound } from '../../src/football/market/talks';
import { firstCard } from '../../src/football/players/cards';
import { placesOf } from '../../src/football/players/places';
import type { FbPlayer } from '../../src/football/players/types';
import { loadWorldDot } from '../../src/football/store/around';
import { loadLoanRound, loadMarketTalkView, marketViewOf, relationSourceOf, tapLoanReply } from '../../src/football/store/market';
import { nightOptsFor, squadNight } from '../../src/football/store/players';
import { playDue } from '../../src/football/store/play';
import { changeClub, xiOf } from '../../src/football/world/people';
import { windowDay } from '../../src/football/world/market';
import { endLoan, retieRealPlayers, signForGood, signingFee, startWorldLoan } from '../../src/football/world/loans';
import { worldWithPeople } from './fixture3a';

const start = '2026-12-06';
const end = addDays(start, 7);
const axes = { Pace: 15, Power: 15, Fuel: 15, Rest: 15, Routine: 15, Shape: 15 };

function habit(id: string, overall: number): FbPlayer {
  return {
    id, overall, name: id, unit: 'Pace', kind: 'steps', art: '', signed: start, on: start, status: 'squad',
    ...firstCard(overall, start), apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [],
  };
}

async function loanFixture() {
  const w = await worldWithPeople(start);
  const p = [...w.people.values()].find((p) => p.clubId === 'ars' && p.position === 'FW' && p.kind === 'player')!;
  const mentee = habit('steps', 60);
  w.roster.set(mentee.id, mentee);
  const stay: LoanStay = {
    key: 'world-stay', loan: p.id, club: 'ars', unit: 'Pace', tier: 'gold', from: start, until: addDays(end, -1),
    apps: [], goals: 0, market: true, world: { name: p.name, rating: p.rating, mentee: mentee.id, done: [] },
  };
  w.save.globe = { ...emptyGlobe(), loans: [stay] };
  startWorldLoan(w, stay, start);
  return { w, p: w.people.get(p.id)!, stay, mentee };
}

const viewOf = (w: Awaited<ReturnType<typeof worldWithPeople>>, date: string) => ({
  date, clocks: [], market: marketViewOf(w.save, date, w.season.tierOf, relationSourceOf(w.save, []), w.people, w.roster),
});

describe('signing a loan player for good', () => {
  it('offers signing only after the stay and charges the budget on acceptance', async () => {
    const { w, p, stay, mentee } = await loanFixture();
    const budget = 10;
    w.save.budget = budget;
    expect(viewOf(w, stay.until).market.leads.some((l) => l.sign)).toBe(false);
    endLoan(w, stay, end);
    await db.fbSave.put(w.save);
    await db.fbPeople.bulkPut([...w.people.values()]);
    await db.fbPlayers.put(mentee);
    const lead = (await loadMarketTalkView(w.save, end)).market!.leads.find((l) => l.sign)!;
    expect(lead.club).toBe('ars');
    const offer = (await loadLoanRound(lead.key, end))!;
    expect(offer.state.terms.kind).toBe('sign');
    const fee = offer.state.terms.fee;
    const accepted = await Promise.all([tapLoanReply(offer, 'agree', end), tapLoanReply(offer, 'agree', end)]);
    expect(accepted.filter(Boolean)).toHaveLength(1);
    expect((await db.fbSave.get('save'))?.budget).toBeCloseTo(budget - fee);
    expect(await db.fbPeople.get(p.id)).toMatchObject({ clubId: 'brabo' });
    expect(await db.fbPlayers.get(`real:${p.id}`)).toMatchObject({ name: p.name, realId: p.id, tiedHabit: mentee.id, unit: 'Pace' });
    expect(await db.fbStories.toArray()).toContainEqual(expect.objectContaining({
      kind: 'signed', facts: { kind: 'signed', personId: p.id, habitId: mentee.id, fee },
    }));
    expect(await loadWorldDot(end)).toBe(true);
    expect(w.news).toContainEqual(expect.objectContaining({ date: start, parcel: 'squad' }));
    expect(await db.fbNews.toArray()).toContainEqual(expect.objectContaining({ date: end, parcel: 'squad' }));
    expect(await loadLoanRound(lead.key, end)).toBeUndefined();
  });

  it('sign after his club changed', async () => {
    const { w, p, stay } = await loanFixture();
    const transferDate = addDays(start, 3);
    for (const other of w.people.values()) if (other.clubId === 'ars' && other.id !== p.id) other.habitId = other.id;
    windowDay(w.people, [
      ...[90, 89, 88].map((rating) => ({ id: `fixture-${rating}`, rating, tier: 1, place: 0 })),
      { id: 'ars', rating: 77, tier: 1, place: 1 },
      { id: 'bay', rating: 76, tier: 1, place: 8 },
    ], { day: 2, season: 1, deadline: false, date: transferDate, seed: 9 });
    expect(w.people.get(p.id)).toMatchObject({ clubId: 'bay', onLoanAt: 'brabo' });
    expect(xiOf(w.people.values(), 'bay').some((person) => person.id === p.id)).toBe(false);
    endLoan(w, stay, end);
    expect(w.people.get(p.id)).toMatchObject({ clubId: 'bay' });
    expect(w.people.get(p.id)).not.toHaveProperty('onLoanAt');
    const view = viewOf(w, end);
    const lead = view.market.leads.find((l) => l.sign)!;
    expect(lead).toMatchObject({ club: 'bay', loan: p.id });
    expect(loanRound(w.save, view, lead.key)?.who).toBe(lead.clubName);
    const signed = signForGood(w, p.id, end);
    expect(signed.realId).toBe(p.id);
    expect(w.people.get(p.id)?.clubs.slice(-2)).toEqual([
      { clubId: 'bay', from: transferDate, to: end }, { clubId: 'brabo', from: end },
    ]);
  });

  it('opens signing at 4 am immediately after the last day of the stay', async () => {
    const { w, p, stay, mentee } = await loanFixture();
    await db.fbSave.put({ ...w.save, lastPlayed: addDays(stay.until, -1) });
    await db.fbPeople.bulkPut([...w.people.values()]);
    await db.fbPlayers.put(mentee);
    await playDue(atOn(end, 240));
    const save = (await db.fbSave.get('save'))!;
    expect(save.lastPlayed).toBe(stay.until);
    expect(await db.fbPeople.get(p.id)).not.toHaveProperty('onLoanAt');
    expect((await loadMarketTalkView(save, end)).market!.leads.find((lead) => lead.loan === p.id && lead.sign)).toBeDefined();
  });

  it('uses the tapped round history to stop at round three and blocks an unaffordable fee', async () => {
    const { w, stay } = await loanFixture();
    endLoan(w, stay, end);
    w.save.budget = 0;
    const view = viewOf(w, end);
    const lead = view.market.leads.find((l) => l.sign)!;
    const opening = loanRound(w.save, view, lead.key)!;
    expect(opening.options.find((o) => o.reply === 'agree')?.ok).toBe(false);
    const first = tapLoanRound(w.save, view, lead.key, 'fee').row.e;
    expect(first.round).toBe(1);
    expect(loanRound(w.save, view, lead.key)?.state.round).toBe(2);
    // Keep the fee negotiable for round two and test the final reply at an affordable budget.
    w.save.loanTalks![0].e.hit = false;
    tapLoanRound(w.save, view, lead.key, 'fee');
    w.save.budget = 10;
    const third = loanRound(w.save, view, lead.key)!;
    expect(third.state.round).toBe(3);
    expect(third.options.map((o) => o.reply)).toEqual(['agree', 'walk']);
  });

  it('charges more for a higher rating and less for an older player or a friendly club', async () => {
    const { p } = await loanFixture();
    const base = { ...p, born: '2000-12-06', rating: 75 };
    expect(signingFee({ ...base, rating: 85 }, 0, 26)).toBeGreaterThan(signingFee(base, 0, 26));
    expect(signingFee({ ...base, born: '1994-12-06' }, 0, 32)).toBeLessThan(signingFee(base, 0, 26));
    expect(signingFee(base, 50, 26)).toBeLessThan(signingFee(base, 0, 26));
  });

  it('keeps the third real player in reserve and fills the rest of the four with habit players', () => {
    const players = [habit('first', 90), habit('second', 85), habit('third', 80), habit('steps', 75), habit('commuter', 70)];
    for (const p of players.slice(0, 3)) p.realId = p.id;
    const result = placesOf(new Map(players.map((p) => [p.id, p])), [], end);
    expect(result.roster.get('third')?.status).toBe('reserve');
    expect([...result.roster.values()].filter((p) => p.status === 'squad')).toHaveLength(4);
  });

  it('counts an academy prospect against the same two real places', () => {
    const first = { ...habit('first', 90), realId: 'first' };
    const second = { ...habit('second', 85), realId: 'second' };
    const prospect = {
      id: 'prospect', realId: 'prospect', name: 'Toby Fen', axis: 'Pace' as const, kind: 'youth' as const,
      potential: 5 as const, what: '', exercise: false, season: 1, logged: [], status: 'growing' as const,
    };
    const roster = new Map([[first.id, first], [second.id, second]]);
    expect(placesOf(roster, [prospect], end).filled.Pace).toEqual([]);
    roster.delete(second.id);
    expect(placesOf(roster, [prospect], end).filled.Pace[0]?.youth).toBe(prospect.id);
  });

  it('scales only the real player when the tied habit is skipped', async () => {
    const { w, p, stay, mentee } = await loanFixture();
    endLoan(w, stay, end);
    const signed = signForGood(w, p.id, end);
    const xi = () => {
      const { opts } = nightOptsFor(w.save, w.roster, w.h, end, undefined, axes);
      return squadNight(w.roster, axes, false, opts).xi;
    };
    const rating = (team: ReturnType<typeof xi>, id: string) => team.find((x) => x.player === id)!.rating;
    const skipped = xi();
    w.h.days.set(end, { date: end, steps: 9000 });
    const kept = xi();
    expect(rating(skipped, signed.id)).toBeLessThan(rating(kept, signed.id));
    expect(rating(skipped, mentee.id)).toBe(rating(kept, mentee.id));
  });

  it('plays at full rating without a tie and re-ties when a habit becomes available', async () => {
    const { w, p, stay, mentee } = await loanFixture();
    stay.world!.mentee = '';
    w.roster.delete(mentee.id);
    endLoan(w, stay, end);
    const signed = signForGood(w, p.id, end);
    const { opts } = nightOptsFor(w.save, w.roster, w.h, end, undefined, axes);
    expect(opts.habitScales?.get(signed.id) ?? 1).toBe(1);
    w.roster.set(mentee.id, mentee);
    retieRealPlayers(w, end, () => true);
    expect(w.roster.get(signed.id)?.tiedHabit).toBe(mentee.id);
  });

  it('keeps signing talks when the club changes and expires them after seven days', async () => {
    const { w, p, stay } = await loanFixture();
    endLoan(w, stay, end);
    const view = viewOf(w, end);
    const lead = view.market.leads.find((l) => l.sign)!;
    tapLoanRound(w.save, view, lead.key, 'fee');
    const player = w.people.get(p.id)!;
    changeClub(player, 'bay', addDays(end, 1));
    w.people.set(player.id, player);
    const last = viewOf(w, addDays(end, 6));
    expect(last.market.leads.find((l) => l.sign)).toMatchObject({ key: lead.key, club: 'bay' });
    expect(loanRound(w.save, last, lead.key)).toMatchObject({ who: 'Bayern', state: { round: 2 } });
    expect(loanRound(w.save, viewOf(w, addDays(end, 7)), lead.key)).toBeUndefined();
  });

  it('re-ties to the habit logged most often in the last four weeks when the mentee leaves', async () => {
    const { w, p, stay, mentee } = await loanFixture();
    endLoan(w, stay, end);
    const signed = signForGood(w, p.id, end);
    w.roster.set(mentee.id, { ...mentee, status: 'left' });
    w.roster.set('rare', habit('rare', 85));
    w.roster.set('regular', habit('regular', 70));
    retieRealPlayers(w, end, (player, day) => player.id === 'regular' ? day >= start : day === start);
    expect(w.roster.get(signed.id)?.tiedHabit).toBe('regular');
    expect(w.stories.find((s) => s.kind === 're-tied')?.facts).toMatchObject({ habitId: 'regular', personId: p.id });
  });
});
