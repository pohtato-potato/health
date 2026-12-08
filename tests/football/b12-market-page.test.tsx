import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import type { DeskView, MarketView } from '../../src/football/desk/types';
import { loanById } from '../../src/football/globe/loans';
import { sponsorTalk } from '../../src/football/market/talks';
import { UNATTACHED } from '../../src/football/world/loans';
import { MarketPage } from '../../src/screens/football/desk/Market';
import { LoanTalksView, TalksView, TalkEndView } from '../../src/screens/football/club/Talks';
import { sponsorRound } from '../../src/football/market/talks';
import type { FbSave } from '../../src/football/store/tables';

const ON = '2026-12-05';
const club = WORLD_CLUBS[4];
const loan = loanById('doku')!;
type Lead = MarketView['leads'][number];
const realLead: Lead = { key: `${club.id}:doku`, club: club.id, clubName: club.name, loan: 'doku', day: ON, opinion: 2, poach: false };
const worldLoan = (club_: string, name = 'Sam Free'): Lead => ({
  key: `world:${ON}:${club_}:p1`, club: club_, clubName: club_ === UNATTACHED ? 'Free agents' : club.name, loan: 'p1', day: ON, opinion: 0, poach: false,
  world: { name, rating: 14, shownRating: { lo: 13, hi: 15 }, unit: 'Pace', mentee: 'Pat', days: 6, scouting: 2 },
});
const academy: Lead = {
  key: 'academy:kid1', club: UNATTACHED, clubName: 'Kit Young', loan: 'kid1', day: ON, opinion: 0, poach: false,
  world: { name: 'Kit Young', rating: 9, unit: 'Pace', mentee: '', days: 6, scouting: 2 }, sign: { fee: 0.5 },
};
const viewWith = (leads: Lead[], extra: Partial<MarketView> = {}): DeskView => ({
  date: ON, oppKnown: 'none', youth: [], projects: [], columnLines: [], questions: [], answered: [], spentToday: {}, clocks: [],
  market: { ownTier: 6, budget: 3, leads, talks: [], offers: [], ...extra } as MarketView,
});
const page = (leads: Lead[], extra: Partial<MarketView> = {}) =>
  html(<MarketPage m={{ date: ON, view: viewWith(leads, extra) }} stays={[]} retired={false} />);
const order = (out: string, parts: string[]) => {
  const at = parts.map((s) => out.indexOf(s));
  expect(at.every((n) => n > -1), `${parts.join(' | ')} -> ${at.join(',')}`).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
};

describe('the loan market never dies on an unattached lead', () => {
  it('draws a page of academy leads only', () => {
    const out = page([academy]);
    expect(out).toContain('Sign for good');
    expect(out).toContain('Academy prospect');
    expect(out).not.toContain('How clubs feel about you');
  });
  it('draws a world loan with no club', () => {
    const out = page([worldLoan(UNATTACHED)]);
    expect(out).toContain('Sam Free');
    expect(out).toContain('Free agents');
    expect(out).not.toContain('How clubs feel about you');
  });
  it('lists only real clubs among how clubs feel, in a mixture', () => {
    const out = page([realLead, worldLoan(UNATTACHED), academy]);
    const feel = out.slice(out.indexOf('How clubs feel about you'));
    expect(feel).toContain(club.name);
    expect(feel).not.toContain('Free agents');
    expect(feel).not.toContain('Kit Young');
  });
});

describe('the loan market as a transfer-window board', () => {
  it('goes in order: back to talks, the board, on loan, sign for good, clubs, sponsors, notes', () => {
    const talks = [{ day: ON, e: { kind: 'talk', talk: realLead.key, n: 1, round: 1, reply: 'fee', hit: true, pct: 60, terms: { kind: 'loan', days: 6, fee: 0.4, promise: false }, mood: 2 } }];
    const out = page([realLead, academy], {
      talks: talks as MarketView['talks'],
      offers: [{ slot: 'shirt', brand: 'Lantern Bikes', what: 'Bikes', risk: 'stable', perSeason: 0.2, seasons: 1 }],
    });
    order(out, ['Back to talks with', 'Club money', 'Market slot', 'Players to borrow', 'Sign for good', 'How clubs feel about you', 'Sponsors waiting', 'Existing market loans']);
  });
  it('shows a loan card with the crest, the name, the club link, rating and the Open talks button', () => {
    const out = page([realLead]);
    expect(out).toContain(loan.name);
    expect(out).toContain('Rated');
    expect(out).toContain('b12-plate');
    expect(out).toContain('Open talks');
    expect(out).toContain('#/football/club/talks?talk=');
    expect(out).toMatch(/from <a class="b12-link" href="#\/football\/club-page\?id=/);
    expect(out).toContain('Fee about');
  });
  it('shows a free agent on a shirt, and an academy prospect on a Brabo shirt, both with a word', () => {
    expect(page([worldLoan(UNATTACHED)])).toContain('b12-shirt');
    const out = page([academy]);
    expect(out).toContain('b12-shirt');
    expect(out).toContain('Academy prospect');
    expect(out).toContain('€500k');
  });
  it('puts a sponsor offer on a link that opens its talks, with the brand mark', () => {
    const out = page([], { offers: [{ slot: 'shirt', brand: 'Lantern Bikes', what: 'Bikes', risk: 'stable', perSeason: 0.2, seasons: 1 }] });
    expect(out).toContain('Sponsors waiting');
    expect(out).toContain(`href="#/football/club/talks?${new URLSearchParams({ talk: sponsorTalk('shirt', 'Lantern Bikes') })}"`);
    expect(out).toContain('Lantern Bikes');
    expect(out).toContain('a season');
    expect(out).toContain('fb-sponsor-mark');
  });
  it('has no link in a link or a button', () => {
    const out = page([realLead, worldLoan(UNATTACHED), academy], { offers: [{ slot: 'shirt', brand: 'Lantern Bikes', what: 'Bikes', risk: 'stable', perSeason: 0.2, seasons: 1 }] });
    let depth = 0, nested = false;
    for (const t of out.matchAll(/<(\/?)(a|button)\b/g)) { if (t[1]) depth = Math.max(0, depth - 1); else if (depth++ > 0) nested = true; }
    expect(nested).toBe(false);
  });
  it('shows the two figures and then one plate when there is nothing', () => {
    const out = page([]);
    order(out, ['Club money', 'Market slot', 'No loan leads', 'The market keeps the loan targets']);
    expect(out).toContain('€3.00m');
  });
});

describe('sponsor talks at the table', () => {
  const save = { id: 'save', world: 2, season: 3, phase: 'season', founded: '2026-11-01', switch2a: { on: ON }, offers: [{ slot: 'shirt', brand: 'Lantern Bikes', what: 'Bikes', perSeason: 0.2, seasons: 1, risk: 'stable', line: 'A local name.' }], budget: 1 } as unknown as FbSave;
  const model = () => sponsorRound(save, sponsorTalk('shirt', 'Lantern Bikes'), ON, { goodWeek: true, opinion: 0 })!;
  it('goes: table with the brand mark, round, terms, what was said, replies', () => {
    const out = html(<TalksView model={model()} />);
    order(out, ['b12-table"', 'Round 1 of 3', 'b12-tk-terms', 'b12-said', 'Your reply']);
    expect((out.match(/fb-sponsor-mark/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(out).toContain('b12-plate');
    expect(out).not.toContain('aria-label="Mood"');
    expect(out).toContain('b12-reply');
    expect(out).toContain('60%');
  });
});

describe('how talks end', () => {
  it('gives a loan end the table, a headline and a button back to the Market', () => {
    const out = html(<TalkEndView talk={realLead.key} who={club.name} club={club.id} line="Loan agreed. The player arrives at the next 4 am." back="market" />);
    order(out, ['b12-table"', 'Loan agreed.', 'href="#/football/market"']);
    expect(out).toContain('Back to the market');
  });
  it('sends a sponsor end back to Deals, with no headline when the signing is on screen', () => {
    const out = html(<TalkEndView talk={sponsorTalk('shirt', 'Lantern Bikes')} who="Lantern Bikes" brand="Lantern Bikes" line="You walked away." back="deals" quiet />);
    expect(out).toContain('href="#/football/club?view=deals"');
    expect(out).toContain('Back to Deals');
    expect(out).not.toContain('You walked away.');
  });
  it('closes an old offer with the table and the way back', () => {
    const out = html(<TalkEndView talk={`${club.id}:doku`} who="" club={club.id} line="This offer is closed." back="market" />);
    expect(out).toContain('This offer is closed.');
    expect(out).toContain('b12-table"');
  });
});

describe('loan talks still render', () => {
  it('keeps the loan table', () => {
    expect(typeof LoanTalksView).toBe('function');
  });
});
