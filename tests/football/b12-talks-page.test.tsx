import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { TALK_LINES } from '../../src/football/look/talks';
import { emptyMaster } from '../../src/football/master/state';
import { MOOD_NAME, type LoanTerms } from '../../src/football/market/market';
import type { LoanRound } from '../../src/football/market/talks';
import type { FbSave } from '../../src/football/store/tables';
import { LoanTalksView } from '../../src/screens/football/club/Talks';

const club = WORLD_CLUBS[2];
const terms: LoanTerms = { kind: 'loan', days: 6, fee: 0.4, promise: true };
const model = (o: { talk?: string; who?: string; club?: string | null; mood?: number; round?: number; options?: LoanRound['options']; terms?: LoanRound['state']['terms'] } = {}): LoanRound => ({
  name: 'Pat Loanee', who: o.who ?? club.name, ...(o.club === null ? {} : { club: o.club ?? club.id }),
  state: { talk: o.talk ?? `${club.id}:doku`, n: 1, round: o.round ?? 1, terms: o.terms ?? terms, mood: o.mood ?? 2, won: [], fails: {}, live: false },
  options: o.options ?? [
    { reply: 'agree', pct: 100, edges: [], terms, ok: true },
    { reply: 'fee', pct: 60, edges: [{ why: 'A good week', d: 10 }, { why: 'Their mood', d: -8 }], terms: { ...terms, fee: 0.3 }, ok: true },
    { reply: 'walk', pct: 100, edges: [], terms, ok: true },
  ],
});
const view = (m: LoanRound, extra: Partial<Parameters<typeof LoanTalksView>[0]> = {}) => html(<LoanTalksView model={m} onReply={() => {}} busy={false} {...extra} />);

describe('loan talks as a table', () => {
  it('goes in order: table, round, terms, what was said, mood meter, replies', () => {
    const out = view(model());
    const at = ['b12-table"', 'Round 1 of 3', 'The terms', 'What was said', 'aria-label="Mood"', 'Your reply'].map((s) => out.indexOf(s));
    expect(at.every((n) => n > -1)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
  it('shows the other club\'s crest and Brabo\'s across the table, and the club as the director', () => {
    const out = view(model());
    expect((out.match(/b12-plate/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(out).toContain(`${club.name}’s director`);
    expect(out).toContain(`href="#/football/club-page?id=${encodeURIComponent(club.id)}"`);
  });
  it('keeps the terms\' wording for a loan and for a signing', () => {
    expect(view(model())).toContain('6 days · €400k · Starts every match');
    const sign = view(model({ terms: { kind: 'sign', fee: 2 } }));
    expect(sign).toContain('transfer fee');
    expect(sign).toContain(`Sign Pat Loanee from`);
    expect(view(model())).toContain('Pat Loanee on loan from');
  });
  it('keeps every reply with its %, its edges and its terms, each a button', () => {
    const out = view(model());
    expect(out.match(/<button/g)).toHaveLength(3);
    expect(out).toContain('Accept loan');
    expect(out).toContain('Walk away');
    expect(out).toContain('60%');
    expect(out).toContain('A good week +10 · Their mood −8');
    expect(out).toContain('The player arrives at the next 4 am.');
    expect(out).toContain('Ask for a smaller fee');
  });
  it('disables a reply that is not ok and says why, and every reply while busy', () => {
    const closed = view(model({ options: [{ reply: 'agree', pct: 100, edges: [], terms, ok: false, why: 'The budget doesn’t cover the fee' }, { reply: 'walk', pct: 100, edges: [], terms, ok: true }] }));
    expect(closed).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*The budget doesn’t cover the fee/);
    expect(closed.match(/disabled=""/g)).toHaveLength(1);
    expect(view(model(), { busy: true }).match(/disabled=""/g)).toHaveLength(3);
  });
  it('names all five moods and the current one in words', () => {
    const out = view(model({ mood: 3 }));
    for (const name of MOOD_NAME) expect(out).toContain(name);
    expect(out).toContain('mood: <b>Warming</b>');
    expect(out.match(/aria-current="step"/g)).toHaveLength(1);
    expect(out.match(/<li class="b12-on"/g)).toHaveLength(4);
    expect(view(model({ mood: 0 }))).toContain('mood: <b>Walked out</b>');
  });
  it('says what was said: the club\'s filled line on round one, else the bank by the last reply and mood', () => {
    const save: Pick<FbSave, 'master' | 'lastPlayed'> = { master: { ...emptyMaster(), fills: [{ field: 'line', subject: club.id, value: 'We want him back by spring.', on: '2026-12-01', chapter: 1 }] }, lastPlayed: '2026-12-02' };
    expect(view(model(), { save })).toContain('“We want him back by spring.”');
    expect(view(model({ round: 2 }), { save })).not.toContain('We want him back by spring.');
    const hit = { row: { e: { hit: true } } } as never;
    const miss = { row: { e: { hit: false } } } as never;
    const said = (o: string) => o.match(/<p>“([^”]*)”<\/p>/)?.[1].replace(/&#x27;/g, "'");
    expect(TALK_LINES.hit.mid).toContain(said(view(model({ round: 2 }), { last: hit })));
    expect(TALK_LINES.miss.mid).toContain(said(view(model({ round: 2 }), { last: miss })));
    expect(TALK_LINES.open.mid).toContain(said(view(model())));
  });
  it('keeps its message after a reply', () => {
    expect(view(model({ round: 2 }), { last: { row: { e: { hit: true } } } as never })).toContain('They agreed to your push.');
    expect(view(model({ round: 2 }), { last: { row: { e: { hit: false } } } as never })).toContain('They turned down your push. The terms stand.');
  });
  it('shows no crest and does not crash when the club cannot be found', () => {
    const out = view(model({ talk: 'made-up-key:doku', who: 'Nobody FC', club: null }));
    expect(out).toContain('Free agent');
    expect((out.match(/b12-plate/g) ?? []).length).toBe(1);
    expect(out).not.toContain('club-page');
    expect(out).toContain('Your reply');
  });
  it('has no link inside a link or a button, and no text under 14 px', () => {
    const out = view(model());
    expect(out).not.toMatch(/<(a|button)[^>]*>(?:(?!<\/(?:a|button)>)[\s\S])*<(a|button)\b/);
    expect(out.replace(/<svg[\s\S]*?<\/svg>/g, '')).not.toMatch(/font-size:\s*(\d|1[0-3])px/);
  });
});

describe('the club across the table comes from the talk, not from guessing at its key', () => {
  const other = WORLD_CLUBS[5];
  it('a prospect\'s key may hold a club id: still no crest, no link, "Free agent"', () => {
    const out = view(model({ talk: `academy:p:${other.id}:2`, who: 'Pat Loanee', club: 'unattached', terms: { kind: 'sign', fee: 1 } }));
    expect(out).not.toContain('club-page');
    expect((out.match(/b12-plate/g) ?? []).length).toBe(1); // Brabo's own
    expect(out).toContain('Free agent');
    expect(out).not.toContain(other.name);
  });
  it('a lead with no club at all reads the same', () => {
    const out = view(model({ talk: `sign:${other.id}:x`, club: null, terms: { kind: 'sign', fee: 1 } }));
    expect(out).not.toContain(`id=${encodeURIComponent(other.id)}`);
    expect(out).toContain('Free agent');
  });
  it('the lead\'s club wins over any club id inside the key', () => {
    const out = view(model({ talk: `${other.id}:doku`, who: club.name, club: club.id }));
    expect(out).toContain(`club-page?id=${encodeURIComponent(club.id)}`);
    expect(out).not.toContain(`club-page?id=${encodeURIComponent(other.id)}`);
  });
});
