import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { db, HealthDB, setDatabase } from '../../src/db/db';
import { addDays, atOn } from '../../src/domain/dates';
import { emptyDesk, type DeskView } from '../../src/football/desk/types';
import { loanById } from '../../src/football/globe/loans';
import { marketStay, openingLoan, type TalkRow } from '../../src/football/market/market';
import { loanRound, tapLoanRound } from '../../src/football/market/talks';
import { hashSeed, rng } from '../../src/football/rng';
import { globeOf } from '../../src/football/store/globe';
import { lapseLoanLeads, loadLoanRound, marketLeads, marketViewOf, noteLoanLeadOpened, relationSourceOf, tapLoanReply } from '../../src/football/store/market';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import type { FbSave } from '../../src/football/store/tables';
import { Football } from '../../src/screens/football/Football';
import { LoanTalksView } from '../../src/screens/football/club/Talks';
import { MarketPage } from '../../src/screens/football/desk/Market';

const route = vi.hoisted(() => ({ path: '/football/desk/talk', params: new URLSearchParams() }));
vi.mock('../../src/router', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/router')>(),
  useRoute: () => route,
}));
vi.mock('../../src/screens/reports/Moved', () => ({
  Moved: ({ to, params }: { to: string; params?: Record<string, string> }) =>
    <a href={`#${to}?${new URLSearchParams(params)}`}>Redirect</a>,
}));

const ON = '2026-12-05';
const BEFORE = addDays(ON, -1);
const CLUB = 'bar';
const TALK = `${CLUB}:doku`;
const loan = loanById('doku')!;
const deskWith = (club = CLUB, expiresOn?: string): FbSave['desk'] => ({
  ...emptyDesk(),
  spends: [{ id: 'lead', day: BEFORE, axis: 'Rest', value: 6, job: 'scout',
    effects: [{ kind: 'lead', club, loan: loan.id, ...(expiresOn ? { expiresOn } : {}) }] }],
});
const saveWith = (club = CLUB): FbSave => ({
  id: 'save', world: 2, season: 1, phase: 'season', day: 1, founded: '2026-11-01', rivals: [],
  eventState: { used: [], clubWorldDue: false }, captains: [], slots: [], earned: [],
  buzz: false, crest: { step: 1, opt: 'a' }, shirt: 'H1', met: [], physioRoom: false, awakenings: {}, firstRunDone: true,
  switch2a: { on: BEFORE }, switch2b: { on: ON }, desk: deskWith(club), budget: 10,
});
const viewOf = (save: FbSave, date = ON): DeskView => ({
  date, oppKnown: 'none', youth: [], projects: [], columnLines: [], questions: [], answered: [], spentToday: {}, clocks: [],
  market: marketViewOf(save, date, undefined, relationSourceOf(save, [])),
});

describe('tapped loan talks', () => {
  it('draws the shown odds with the good-week edge and repeats the same outcome for the same seed', () => {
    let hits = 0;
    for (let i = 0; i < 1000; i++) {
      const club = `loan-${hashSeed('fixture', String(i)).toString(36)}`;
      const talk = `${club}:doku`;
      const save = saveWith(club);
      const view = viewOf(save);
      const shown = loanRound(save, view, talk, true)!.options.find((o) => o.reply === 'fee')!;
      expect(shown).toMatchObject({ pct: 60, edges: [{ why: 'A good week', d: 10 }] });
      const { row: { e } } = tapLoanRound(save, view, talk, 'fee', true);
      expect(e.pct).toBe(shown.pct);
      expect(e.hit).toBe(rng(hashSeed('talk', talk, '1', '1'))() * 100 < shown.pct);
      expect(tapLoanRound(saveWith(club), view, talk, 'fee', true).row.e).toEqual(e);
      if (e.hit) hits++;
    }
    expect(Math.abs(hits / 10 - 60)).toBeLessThanOrEqual(3);
  });

  it('resumes the latest Desk round even when the part 2a snapshot predates it, and offers only accept or walk in round three', () => {
    const save = saveWith();
    const first: TalkRow['e'] = {
      kind: 'talk', talk: TALK, n: 1, round: 1, reply: 'fee', pct: 50, hit: false, mood: 1,
      terms: openingLoan(loan.tier, 6, 0),
    };
    save.talks = [];
    save.desk!.spends.push({ id: 'round-1', day: BEFORE, axis: 'Pace', value: 3, job: 'negotiate', effects: [first] });
    expect(loanRound(save, viewOf(save), TALK)?.state.round).toBe(2);
    tapLoanRound(save, viewOf(save), TALK, 'days');
    const model = loanRound(save, viewOf(save), TALK)!;
    expect(model.options.map((o) => o.reply)).toEqual(['agree', 'walk']);
    const html = renderToStaticMarkup(<LoanTalksView model={model} onReply={() => {}} busy={false} />);
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('Accept loan');
    expect(html).toContain('Walk away');
    expect(() => tapLoanRound(save, viewOf(save), TALK, 'promise')).toThrow();
  });

  it('reserves the slot and debits the fee once when accepted, including concurrent and later replays', async () => {
    setDatabase(new HealthDB('fb-loan-taps'));
    await foundClub(BEFORE, { shirt: 'H1', crest: 'a' });
    const { desk, switch2a, switch2b, budget } = saveWith();
    await db.fbSave.update('save', { desk, switch2a, switch2b, budget, lastPlayed: BEFORE });
    const shown = (await loadLoanRound(TALK, ON))!;
    const terms = shown.state.terms;
    if (terms.kind !== 'loan') throw new Error('Expected a loan offer');
    const accepted = await Promise.all([tapLoanReply(shown, 'agree', ON), tapLoanReply(shown, 'agree', ON)]);
    expect(accepted.filter(Boolean)).toHaveLength(1);
    expect(await tapLoanReply(shown, 'agree', ON)).toBeUndefined();
    const save = (await db.fbSave.get('save'))!;
    const stay = marketStay({ talk: TALK, n: 1, club: CLUB, loan: loan.id, ...terms }, loan.unit, loan.tier, ON);
    expect(globeOf(save).loans).toEqual([stay]);
    expect(viewOf(save).market?.slot).toEqual({ name: loan.name, until: stay.until });
    expect(save.budget).toBe(Math.round((budget - terms.fee) * 1000) / 1000);
    expect(save.desk).toEqual(desk);
    expect(await db.fbNews.where('date').equals(stay.from).toArray()).toMatchObject([{ text: expect.stringContaining(`${loan.name} joins on loan`) }]);
    await playDue(atOn(stay.from, 240));
    const played = (await db.fbSave.get('save'))!;
    expect(globeOf(played).loans.filter((x) => x.market)).toHaveLength(1);
    expect(played.budget).toBe(save.budget);
  });

  it.each([undefined, addDays(ON, 2)])('lapses an unopened lead once at its expiry (%s)', (expiresOn) => {
    const save = saveWith();
    save.desk = deskWith(CLUB, expiresOn);
    const expiry = expiresOn ?? addDays(ON, 7);
    expect(lapseLoanLeads(save, addDays(expiry, -1))).toEqual([]);
    expect(lapseLoanLeads(save, expiry)).toMatchObject([{ text: `${loan.name}'s loan went elsewhere.` }]);
    expect(lapseLoanLeads(save, addDays(expiry, 1))).toEqual([]);
    expect(marketLeads(save, expiry)).toEqual([]);
  });

  it('publishes the expiry news at 4 am on the expiry date and retains one line after catch-up', async () => {
    const expiry = addDays(ON, 2);
    setDatabase(new HealthDB('fb-loan-lapse'));
    await foundClub(BEFORE, { shirt: 'H1', crest: 'a' });
    const { switch2a, switch2b } = saveWith();
    await db.fbSave.update('save', { desk: deskWith(CLUB, expiry), switch2a, switch2b, switch3a: { on: addDays(expiry, 2) }, lastPlayed: BEFORE });
    await playDue(atOn(expiry, 240));
    const news = () => db.fbNews.filter((n) => n.text === `${loan.name}'s loan went elsewhere.`).toArray();
    expect(await news()).toMatchObject([{ date: expiry }]);
    await playDue(atOn(addDays(expiry, 1), 240));
    expect(await news()).toHaveLength(1);
  });

  it('keeps a lead opened from the talks page past the expiry', async () => {
    setDatabase(new HealthDB('fb-loan-opened'));
    await db.fbSave.put(saveWith());
    await noteLoanLeadOpened(TALK, ON);
    const saved = (await db.fbSave.get('save'))!;
    expect(lapseLoanLeads(saved, addDays(ON, 7))).toEqual([]);
    expect(loanRound(saved, viewOf(saved, addDays(ON, 7)), TALK)).toBeDefined();
  });
});

describe('loan market routes', () => {
  it('links an open lead to club talks on the retired Market screen', () => {
    const save = saveWith();
    const m = { date: ON, view: viewOf(save), desk: save.desk!, dice: [], left: [], shut: true };
    const html = renderToStaticMarkup(<MarketPage m={m} stays={[]} retired />);
    expect(html).toContain('Open talks');
    expect(html).toContain('#/football/club/talks?talk=bar%3Adoku');
    expect(html).not.toContain('/football/desk/');
  });

  it('opens the lending club from the lead, with no link inside a link', () => {
    const save = saveWith();
    const m = { date: ON, view: viewOf(save), desk: save.desk!, dice: [], left: [], shut: true };
    const html = renderToStaticMarkup(<MarketPage m={m} stays={[]} retired />);
    expect(html).toMatch(/from <a class="b12-link" href="#\/football\/club-page\?id=bar"/);
    let depth = 0, nested = false;
    for (const t of html.matchAll(/<(\/?)(a|button)\b/g)) { if (t[1]) depth = Math.max(0, depth - 1); else if (depth++ > 0) nested = true; }
    expect(nested).toBe(false);
  });

  it('redirects an old Desk link with the talk parameter intact', () => {
    route.params = new URLSearchParams({ talk: TALK });
    expect(renderToStaticMarkup(<Football />)).toContain('#/football/club/talks?talk=bar%3Adoku');
  });
});
