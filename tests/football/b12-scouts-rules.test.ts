import { describe, expect, it } from 'vitest';
import type { Fact, ScoutEffect } from '../../src/football/fog/fog';
import { deskFinds, ticketOf, tripBack } from '../../src/football/look/scouts';
import { emptyMaster } from '../../src/football/master/state';
import type { Scout, ScoutWorld } from '../../src/football/scouts/scouts';
import type { FbSave } from '../../src/football/store/tables';
import type { Person } from '../../src/football/world/types';

const world: ScoutWorld = { ownTier: 5, clubs: [
  { id: 'ars', name: 'Northgate', tier: 1, facts: new Set<Fact>() },
  { id: 'ct-por', name: 'Porto Wharf', tier: 2, facts: new Set<Fact>() },
] };
const scout = (o: Partial<Scout> = {}): Scout => ({ id: 's1', name: 'Mira Osei', target: 'ars', filled: 2, ...o });
const withFills = (fills: NonNullable<FbSave['master']>['fills'], lastPlayed = '2026-12-10'): Pick<FbSave, 'master' | 'lastPlayed' | 'scoutLog'> =>
  ({ master: { ...emptyMaster(), fills }, lastPlayed, scoutLog: [] });

describe('a scout\'s ticket', () => {
  it('takes the watched club\'s crest, colours and city, with progress as words', () => {
    const t = ticketOf(scout(), world, withFills([]), '2026-12-10');
    expect(t).toMatchObject({ crest: 'ars', kit: 'ars', from: 'Antwerp', filled: 2, size: 2 });
    expect(t.back).toBeUndefined();
    expect(t.to.length).toBeGreaterThan(0);
  });
  it('is Brabo orange with no crest of any club for a division or the clubs abroad', () => {
    const div = ticketOf(scout({ target: 'div:3', filled: 1 }), world, undefined, '2026-12-10');
    expect(div).toMatchObject({ kit: 'brabo', name: 'Division Three', to: 'Division Three', size: 4 });
    expect(div.crest).toBeUndefined();
    const abroad = ticketOf(scout({ target: 'abroad' }), world, undefined, '2026-12-10');
    expect(abroad).toMatchObject({ kit: 'brabo', name: 'The clubs abroad', size: 4 });
    expect(abroad.crest).toBeUndefined();
  });
  it('does not crash on a club the world no longer has', () => {
    expect(ticketOf(scout({ target: 'gone' }), world, undefined, '2026-12-10')).toMatchObject({ kit: 'gone' });
  });
});

describe('"Back on"', () => {
  const trip = (value: string, id = 's1') => ({ field: 'trip' as const, subject: id, value, on: '2026-12-08', chapter: 1 });
  it('shows while the filled date is ahead, and not on the day or after', () => {
    const save = withFills([trip('2026-12-12')]);
    expect(tripBack(save, 's1', '2026-12-10')).toBe('Back on 12 Dec');
    expect(tripBack(save, 's1', '2026-12-11')).toBe('Back on 12 Dec');
    expect(tripBack(save, 's1', '2026-12-12')).toBeUndefined();
    expect(tripBack(save, 's1', '2026-12-20')).toBeUndefined();
  });
  it('is for that scout only, and absent with no fill or a fill not yet played', () => {
    expect(tripBack(withFills([trip('2026-12-12', 's2')]), 's1', '2026-12-10')).toBeUndefined();
    expect(tripBack(withFills([]), 's1', '2026-12-10')).toBeUndefined();
    expect(tripBack(withFills([{ ...trip('2026-12-12'), on: '2026-12-15' }]), 's1', '2026-12-10')).toBeUndefined();
    expect(tripBack(undefined, 's1', '2026-12-10')).toBeUndefined();
  });
  it('goes into the ticket', () => {
    expect(ticketOf(scout(), world, withFills([trip('2026-12-12')]), '2026-12-10').back).toBe('Back on 12 Dec');
  });
});

describe('on your desk', () => {
  const person = (id: string, o: Partial<Person> = {}): Person => ({
    id, kind: 'player', clubId: 'ars', name: `Name ${id}`, born: '2001-01-01', nation: 'ENG', position: 'DF', rating: 70, potential: 75,
    form: [], season: { goals: 0, yellows: 0, reds: 0, apps: 0 }, total: { goals: 0, apps: 0 }, clubs: [], retired: null, ...o,
  });
  const entry = (day: string, target: string, o: Partial<ScoutEffect> = {}) => ({ day, e: { kind: 'scout' as const, target, reveal: {}, before: 20, after: 30, ...o } });
  const input = (log: ReturnType<typeof entry>[], o: { people?: Person[]; xi?: Record<string, string[]>; facts?: Record<string, Fact[]>; fills?: NonNullable<FbSave['master']>['fills'] } = {}) => ({
    save: { ...withFills(o.fills ?? []), scoutLog: log },
    person: (id: string) => (o.people ?? []).find((p) => p.id === id),
    inXi: (id: string, club: string) => (o.xi?.[club] ?? []).includes(id),
    clubFacts: (club: string) => new Set<Fact>(o.facts?.[club] ?? []),
  });

  it('is the newest six entries that found people or facts, newest first', () => {
    const log = Array.from({ length: 9 }, (_, i) => entry(`2026-12-0${i + 1}`, 'ars', { reveal: { ars: ['kit'] } }));
    log.push(entry('2026-12-10', 'ars'));
    const cards = deskFinds(input(log));
    expect(cards).toHaveLength(6);
    expect(cards.map((c) => c.day)).toEqual(['2026-12-09', '2026-12-08', '2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04']);
  });
  it('says nothing found as no cards', () => {
    expect(deskFinds(input([entry('2026-12-01', 'div:3')]))).toEqual([]);
    expect(deskFinds(input([]))).toEqual([]);
  });
  it('puts facts in words, for a club and for a division', () => {
    const [div, club] = deskFinds(input([
      entry('2026-12-02', 'div:3', { reveal: { a: ['kit', 'rating'], b: ['kit'] } }),
      entry('2026-12-01', 'ars', { reveal: { ars: ['kit', 'rating', 'style'] } }),
    ]));
    expect(club).toMatchObject({ crest: 'ars', facts: 'Learned their kit, their rating and how they play.' });
    expect(div).toMatchObject({ kit: 'brabo', facts: '2 clubs gave up their kit and their rating.' });
    expect(div.crest).toBeUndefined();
  });
  it('shows people by name, in their club colour, a link only when the club page already shows him', () => {
    const cards = deskFinds(input([entry('2026-12-02', 'ars', { people: ['a', 'b', 'c'] })], {
      people: [person('a'), person('b'), person('c', { clubId: null, kind: 'free', name: 'Invented Kid', invented: true })],
      xi: { ars: ['a'] }, facts: { ars: ['rating'] },
    }));
    const [a, b, c] = cards[0].people;
    expect(a).toMatchObject({ name: 'Name a', clubId: 'ars', link: true, rating: 70 });
    expect(b).toMatchObject({ name: 'Name b', link: false });
    expect(c).toMatchObject({ name: 'Invented Kid', clubId: null, link: false });
  });
  it('never shows a rating the club has not been scouted for, and shows stars from a fill as "4 of 5 stars"', () => {
    const fills = [{ field: 'stars' as const, subject: 'Name a', value: '4', on: '2026-12-05', chapter: 1 }];
    const log = [entry('2026-12-02', 'ars', { people: ['a'] })];
    const hidden = deskFinds(input(log, { people: [person('a')], fills }));
    expect(hidden[0].people[0].rating).toBeUndefined();
    expect(hidden[0].people[0].stars).toBe(4);
    const shown = deskFinds(input(log, { people: [person('a')], facts: { ars: ['rating'] } }));
    expect(shown[0].people[0].rating).toBe(70);
    expect(shown[0].people[0].stars).toBeUndefined();
  });
  describe('a find that lists a whole eleven', () => {
    const eleven = Array.from({ length: 11 }, (_, i) => person(`e${i}`, { rating: 60 + ((i * 7) % 11) }));
    const ids = eleven.map((p) => p.id);
    it('shows three people, the best rated first when ratings may show, and counts the rest', () => {
      const [card] = deskFinds(input([entry('2026-12-02', 'ars', { people: ids })], { people: eleven, facts: { ars: ['rating'] } }));
      const best = [...eleven].sort((a, b) => b.rating - a.rating).slice(0, 3).map((p) => p.id);
      expect(card.people.map((p) => p.id)).toEqual(best);
      expect(card.people.map((p) => p.rating)).toEqual([...card.people.map((p) => p.rating as number)].sort((a, b) => b - a));
      expect(card.more).toBe(8);
    });
    it('keeps the listed order, and shows no rating, when the club has not been scouted for its rating', () => {
      const [card] = deskFinds(input([entry('2026-12-02', 'ars', { people: ids })], { people: eleven }));
      expect(card.people.map((p) => p.id)).toEqual(['e0', 'e1', 'e2']);
      expect(card.people.every((p) => p.rating === undefined)).toBe(true);
      expect(card.more).toBe(8);
    });
    it('has no "more" for three or fewer', () => {
      const [card] = deskFinds(input([entry('2026-12-02', 'ars', { people: ids.slice(0, 3) })], { people: eleven }));
      expect(card.people).toHaveLength(3);
      expect(card.more).toBe(0);
    });
  });
  it('ignores a person the world cannot find, and a bad stars value', () => {
    const fills = [{ field: 'stars' as const, subject: 'Name a', value: '9', on: '2026-12-05', chapter: 1 }];
    const cards = deskFinds(input([entry('2026-12-02', 'ars', { people: ['missing', 'a'] })], { people: [person('a')], fills }));
    expect(cards[0].people.map((p) => p.id)).toEqual(['a']);
    expect(cards[0].people[0].stars).toBeUndefined();
  });
});
