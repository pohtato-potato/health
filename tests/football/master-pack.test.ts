import { describe, expect, it } from 'vitest';
import { checkPack } from '../../src/football/master/pack';

const CLUBS = new Set(['sev', 'rafc', 'rbl', 'bra']);
const base = () => ({
  app: 'health', kind: 'storypack', version: 1, chapter: 1, writtenAt: '2026-12-07',
  chronicle: { title: 'The story so far', opening: 'It begins.' },
  events: [
    { id: 'e1', on: '2026-12-09', move: { type: 'score', home: 'sev', away: 'rafc', comp: 'league', score: [0, 3] } },
    { id: 'e2', on: '2026-12-10', move: { type: 'rival', a: 'brabo', b: 'rafc', why: 'old debts' } },
  ],
});
const withMove = (move: unknown) => ({ ...base(), events: [{ id: 'x', on: '2026-12-09', move }] });
const errs = (raw: unknown) => {
  const r = checkPack(raw, CLUBS);
  return r.ok ? [] : r.errors;
};

describe('checkPack', () => {
  it('accepts a minimal valid pack', () => {
    const r = checkPack(base(), CLUBS);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pack.events).toHaveLength(2);
  });
  it('refuses a wrong header', () => {
    expect(errs({ ...base(), kind: 'backup' }).join()).toMatch(/header/);
    expect(errs({ ...base(), version: 2 }).join()).toMatch(/header/);
    expect(errs(null)).not.toEqual([]);
  });
  it('refuses chapter 0', () => {
    expect(errs({ ...base(), chapter: 0 }).join()).toMatch(/chapter/);
    expect(errs({ ...base(), chapter: 1.5 }).join()).toMatch(/chapter/);
  });
  it('refuses a bad date', () => {
    expect(errs({ ...base(), writtenAt: '7 Dec' }).join()).toMatch(/writtenAt/);
    const p = base();
    p.events[0].on = '2026-13-45x';
    expect(errs(p).join()).toMatch(/on must be/);
  });
  it('refuses an unknown move and says to use the wishlist', () => {
    expect(errs(withMove({ type: 'merger', a: 'sev' })).join()).toMatch(/events\[0\]: unknown move type.*wishlist/);
    expect(errs(withMove({ type: 'merger', a: 'sev' })).join()).not.toMatch(/merger/);
  });
  it('refuses a missing field and an extra field', () => {
    expect(errs(withMove({ type: 'sack', club: 'sev' })).join()).toMatch(/events\[0\]: sack needs why/);
    expect(errs(withMove({ type: 'sack', club: 'sev', why: 'x', colour: 'red' })).join()).toMatch(/does not take colour/);
  });
  it('refuses a non-club id', () => {
    expect(errs(withMove({ type: 'sack', club: 'zzz', why: 'x' })).join()).toMatch(/events\[0\]: club is not a known club id/);
    expect(errs(withMove({ type: 'sack', club: 'zzz', why: 'x' })).join()).not.toMatch(/zzz/);
  });
  it('refuses score/injury/form/sack/hire/transfer/loan naming brabo', () => {
    const moves = [
      { type: 'score', home: 'brabo', away: 'rafc', comp: 'league', score: [1, 0] },
      { type: 'injury', person: 'A B', club: 'brabo', days: 5, what: 'knee' },
      { type: 'form', club: 'brabo', delta: 2, days: 5, why: 'x' },
      { type: 'sack', club: 'brabo', why: 'x' },
      { type: 'hire', club: 'brabo', person: 'A B', from: 'free' },
      { type: 'transfer', person: 'A B', from: 'sev', to: 'brabo', fee: 3 },
      { type: 'loan', person: 'A B', from: 'brabo', to: 'sev', until: '2027-01-01' },
    ];
    for (const m of moves) expect(errs(withMove(m)).join(), m.type).toMatch(/may not touch Brabo/);
    // the app's own id for Brabo is refused too
    expect(errs(withMove({ type: 'sack', club: 'bra', why: 'x' })).join()).toMatch(/may not touch Brabo/);
  });
  it('allows rival/news/storyline naming brabo', () => {
    expect(errs(withMove({ type: 'rival', a: 'brabo', b: 'sev', why: 'x' }))).toEqual([]);
    expect(errs(withMove({ type: 'news', where: 'front', headline: 'h', text: 't', clubs: ['brabo'], people: [] }))).toEqual([]);
    expect(errs(withMove({ type: 'storyline', id: 's', action: 'open', title: 't', text: 'x', clubs: ['brabo', 'sev'] }))).toEqual([]);
  });
  it('refuses score outside 0-15, form outside -10..10, injury days outside 1-200', () => {
    expect(errs(withMove({ type: 'score', home: 'sev', away: 'rafc', comp: 'league', score: [16, 0] })).join()).toMatch(/score is/);
    expect(errs(withMove({ type: 'score', home: 'sev', away: 'rafc', comp: 'league', score: [1] })).join()).toMatch(/score is/);
    expect(errs(withMove({ type: 'form', club: 'sev', delta: 11, days: 5, why: 'x' })).join()).toMatch(/delta/);
    expect(errs(withMove({ type: 'injury', person: 'A B', club: 'sev', days: 0, what: 'x' })).join()).toMatch(/days from 1 to 200/);
    expect(errs(withMove({ type: 'injury', person: 'A B', club: 'sev', days: 201, what: 'x' })).join()).toMatch(/days from 1 to 200/);
  });
  it('refuses duplicate event ids', () => {
    const p = base();
    p.events[1].id = 'e1';
    expect(errs(p).join()).toMatch(/duplicate id/);
  });
  it('lists every error, not just the first', () => {
    const p = { ...base(), chapter: 0, writtenAt: 'nope', chronicle: { title: '' } };
    expect(errs(p).length).toBe(3);
  });
  it('type-checks every move field (each malformed example is refused, naming where and not the value)', () => {
    const bad: [string, unknown][] = [
      ['person number', { type: 'hire', club: 'sev', person: 42, from: 'free' }],
      ['clubs string', { type: 'news', where: 'front', headline: 'h', text: 't', clubs: 'sev' }],
      ['clubs unknown', { type: 'news', where: 'front', headline: 'h', text: 't', clubs: ['plotclub'] }],
      ['people number list', { type: 'news', where: 'front', headline: 'h', text: 't', people: [3] }],
      ['headline object', { type: 'news', where: 'front', headline: { a: 1 }, text: 't' }],
      ['where unknown', { type: 'news', where: 'moon', headline: 'h', text: 't' }],
      ['text too long', { type: 'chat', speaker: 's', text: 'x'.repeat(2001) }],
      ['name too long', { type: 'chat', speaker: 's'.repeat(201), text: 't' }],
      ['form days huge', { type: 'form', club: 'sev', delta: 1, days: 1e9, why: 'x' }],
      ['form days 0', { type: 'form', club: 'sev', delta: 1, days: 0, why: 'x' }],
      ['fee negative', { type: 'transfer', person: 'A B', from: 'sev', to: 'rafc', fee: -1 }],
      ['fee NaN-ish string', { type: 'transfer', person: 'A B', from: 'sev', to: 'rafc', fee: '3' }],
      ['loan until someday', { type: 'loan', person: 'A B', from: 'sev', to: 'rafc', until: 'someday' }],
      ['loan until 2026-02-30', { type: 'loan', person: 'A B', from: 'sev', to: 'rafc', until: '2026-02-30' }],
      ['club number', { type: 'sack', club: 7, why: 'x' }],
    ];
    for (const [name, mv] of bad) {
      const out = errs(withMove(mv));
      expect(out.length, name).toBeGreaterThan(0);
      expect(out.join(), name).toMatch(/^events\[0\]/);
      expect(out.join(), name).not.toMatch(/plotclub/);
    }
  });
  it('refuses dates that are not on the calendar', () => {
    const p = base();
    p.events[0].on = '2026-99-99';
    expect(errs(p).join()).toMatch(/events\[0\]: on must be a real/);
    expect(errs({ ...base(), writtenAt: '2026-02-30' }).join()).toMatch(/writtenAt/);
  });
  it('checks the front like the chronicle, and the wishlist, notebook and event count', () => {
    expect(errs({ ...base(), front: { on: '2026-12-09', headline: 'x', text: 'y', clubs: 'sev' } }).join()).toMatch(/front: clubs/);
    expect(errs({ ...base(), front: { on: '2026-12-09', headline: 4, text: 'y' } }).join()).toMatch(/front: needs a headline/);
    expect(errs({ ...base(), front: { on: 'x', headline: 'a', text: 'y' } }).join()).toMatch(/front: on must be/);
    expect(errs({ ...base(), wishlist: { want: 'x' } }).join()).toMatch(/wishlist/);
    expect(errs({ ...base(), wishlist: [{ want: 5 }] }).join()).toMatch(/wishlist\[0\]/);
    expect(errs({ ...base(), wishlist: [{ want: 'x', why: 'y' }] })).toEqual([]);
    expect(errs({ ...base(), notebook: 'n'.repeat(20001) }).join()).toMatch(/notebook/);
    expect(errs({ ...base(), notebook: 3 }).join()).toMatch(/notebook/);
    const many = Array.from({ length: 201 }, (_, i) => ({ id: `e${i}`, on: '2026-12-09', move: { type: 'chat', speaker: 's', text: 't' } }));
    expect(errs({ ...base(), events: many }).join()).toMatch(/events: must be a list of at most 200/);
    expect(errs({ ...base(), chronicle: { title: 'a', opening: { x: 1 } } }).join()).toMatch(/chronicle/);
    expect(errs({ ...base(), lore: [{ id: 'l', text: 3 }] }).join()).toMatch(/lore\[0\]/);
  });
  it('refuses anything dated on or before the last day played, without echoing it', () => {
    const r = checkPack(base(), CLUBS, '2026-12-09');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['events[0]: that day is already played']);
    expect(checkPack(base(), CLUBS, '2026-12-08').ok).toBe(true);
    const page = { ...base(), chronicle: { title: 't', opening: 'o', pages: [{ on: '2026-12-01', title: 'p', text: 'x' }] } };
    expect(checkPack(page, CLUBS, '2026-12-05')).toMatchObject({ ok: false, errors: ['chronicle.pages[0]: that day is already played'] });
    const front = { ...base(), front: { on: '2026-12-05', headline: 'h', text: 't' } };
    expect(checkPack(front, CLUBS, '2026-12-05')).toMatchObject({ ok: false, errors: ['front: that day is already played'] });
  });
});
