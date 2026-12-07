import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyMasterDay, forcedScore, formDelta } from '../../src/football/master/apply';
import type { Move, PackEvent } from '../../src/football/master/pack';
import { emptyMaster } from '../../src/football/master/state';
import { foldNight, type World } from '../../src/football/store/play';
import { OWN } from '../../src/football/store/season';
import { peopleAt } from '../../src/football/world/people';
import type { Person } from '../../src/football/world/types';
import { worldWithPeople } from './fixture3a';

const DAY = '2026-12-06';
let w: World;
let n = 0;
const ev = (on: string, move: Move): PackEvent => ({ id: `t${++n}`, on, move });
const queue = (...evs: PackEvent[]) => { w.save.master = { ...emptyMaster(), chapter: 1, queue: evs }; };
const clubsOtherThanBrabo = () => [...w.clubs.keys()].filter((c) => c !== OWN);
const playerAt = (club: string): Person => [...peopleAt(w.people, club)].find((p) => p.kind === 'player' && !p.habitId)!;
const managerAt = (club: string): Person | undefined => [...peopleAt(w.people, club)].find((p) => p.kind === 'manager');
const log = () => w.save.master!.log;
const masterStories = () => w.stories.filter((s) => s.kind === 'master');

beforeEach(async () => { w = await worldWithPeople(DAY); n = 0; });

/** Two clubs that have people, put into the first matchday (the sample world only seeds a few clubs). */
function firstOtherFixture(): [string, string] {
  const [h, a] = clubsOtherThanBrabo().filter((c) => playerAt(c));
  const tier = w.season.tierOf[h] as never;
  (w.season.fixtures as Record<number, [string, string][][]>)[tier][0][0] = [h, a];
  return [h, a];
}

describe('forced scores', () => {
  it('a forced score replaces the simulated one and the stored WorldMatch has that many scorers', () => {
    const [h, a] = firstOtherFixture();
    queue(ev(DAY, { type: 'score', home: h, away: a, comp: 'league', score: [4, 2] }));
    foldNight(w, DAY, true);
    const played = Object.values(w.season.results).flat().find((r) => r.home === h && r.away === a)!;
    expect(played.score).toEqual([4, 2]);
    const wm = w.worldMatches.find((m) => m.home === h && m.away === a)!;
    expect(wm.score).toEqual([4, 2]);
    expect(wm.scorers).toHaveLength(6);
    expect(w.save.master!.queue).toEqual([]);
    expect(log()).toEqual([expect.objectContaining({ ok: true })]);
  });
  it('a score for a match that does not exist is logged and dropped at the end of its day', () => {
    const [h, a] = firstOtherFixture();
    queue(ev(DAY, { type: 'score', home: a, away: h, comp: 'league', score: [1, 1] }));
    foldNight(w, DAY, true);
    expect(w.save.master!.queue).toEqual([]);
    expect(log()[0]).toMatchObject({ ok: false, why: 'no such match that day' });
  });
  it('a forced score naming brabo is never used, even if edited in by hand', () => {
    queue(ev(DAY, { type: 'score', home: 'brabo', away: clubsOtherThanBrabo()[0], comp: 'league', score: [9, 0] }));
    applyMasterDay(w, DAY);
    expect(forcedScore(w, DAY, 'league', OWN, clubsOtherThanBrabo()[0])).toBeUndefined();
    expect(log()[0]).toMatchObject({ ok: false });
  });
  it('forcedScore matches cup comps and friendlies by kind', () => {
    const [h, a] = clubsOtherThanBrabo();
    queue(ev(DAY, { type: 'score', home: h, away: a, comp: 'cup', score: [2, 0] }), ev(DAY, { type: 'score', home: a, away: h, comp: 'friendly', score: [0, 5] }));
    expect(forcedScore(w, DAY, 'league', h, a)).toBeUndefined();
    expect(forcedScore(w, DAY, 'tiercup', h, a)).toEqual([2, 0]);
    expect(forcedScore(w, DAY, 'friendly', a, h)).toEqual([0, 5]);
    expect(w.save.master!.queue).toEqual([]);
  });
});

describe('moves', () => {
  it('a move that throws is logged ok:false and the night carries on', () => {
    const c = clubsOtherThanBrabo()[0];
    // A hand-edited queue with a string where the list of clubs belongs: mapping over it would throw.
    queue(ev(DAY, { type: 'news', where: 'roundup', headline: 'h', text: 't', clubs: 'sev' } as unknown as Move), ev(DAY, { type: 'form', club: c, delta: 2, days: 3, why: 'x' }));
    expect(() => applyMasterDay(w, DAY)).not.toThrow();
    expect(log()[0]).toMatchObject({ ok: false });
    expect(log()[1]).toMatchObject({ ok: true });
    expect(w.save.master!.forms).toHaveLength(1);
  });
  it('a move dated before today is logged as day already played', () => {
    const c = clubsOtherThanBrabo()[0];
    queue(ev('2026-12-01', { type: 'form', club: c, delta: 5, days: 3, why: 'x' }));
    applyMasterDay(w, DAY);
    expect(log()[0]).toMatchObject({ ok: false, why: 'day already played' });
    expect(w.save.master!.queue).toEqual([]);
    expect(w.save.master!.forms).toEqual([]);
  });
  it('injury, sack, hire, transfer, loan each change the person and push a story', () => {
    const [a, b] = clubsOtherThanBrabo().filter((c) => managerAt(c) && playerAt(c));
    const inj = playerAt(a), mover = playerAt(b), boss = managerAt(a)!;
    const loanee = [...peopleAt(w.people, b)].find((p) => p.kind === 'player' && !p.habitId && p.id !== mover.id)!;
    queue(
      ev(DAY, { type: 'injury', person: inj.name, club: a, days: 12, what: 'a knee' }),
      ev(DAY, { type: 'sack', club: a, why: 'results' }),
      ev(DAY, { type: 'hire', club: a, person: 'Round Newman', from: 'free' }),
      ev(DAY, { type: 'transfer', person: mover.name, from: b, to: a, fee: 3 }),
      ev(DAY, { type: 'loan', person: loanee.name, from: b, to: a, until: '2026-12-20' }),
    );
    applyMasterDay(w, DAY);
    expect(log().every((l) => l.ok)).toBe(true);
    expect(inj.banned).toBe(12);
    expect(boss.kind).toBe('free');
    expect(boss.clubId).toBeNull();
    const fresh = managerAt(a)!;
    expect(fresh.name).toBe('Round Newman');
    expect(mover.clubId).toBe(a);
    expect(loanee.clubId).toBe(a);
    expect(masterStories().length).toBeGreaterThanOrEqual(1);
    for (const k of ['sacking', 'hiring', 'transfer']) expect(w.stories.some((s) => s.kind === k)).toBe(true);
    // the loan comes back on its day
    expect(w.save.master!.queue).toHaveLength(1);
    applyMasterDay(w, '2026-12-20');
    expect(loanee.clubId).toBe(b);
    expect(w.save.master!.queue).toEqual([]);
  });
  it('a transfer of someone no longer at from is logged with the reason', () => {
    const [a, b] = clubsOtherThanBrabo().filter((c) => playerAt(c));
    const p = playerAt(a);
    queue(ev(DAY, { type: 'transfer', person: p.name, from: b, to: a, fee: 1 }), ev(DAY, { type: 'sack', club: 'nowhere-fc', why: 'x' }));
    applyMasterDay(w, DAY);
    expect(log()[0]).toMatchObject({ ok: false });
    expect(log()[0].why).toMatch(/not at/);
    expect(log()[1]).toMatchObject({ ok: false });
    expect(p.clubId).toBe(a);
  });
  it('form raises the club\'s rating until it runs out', () => {
    const c = clubsOtherThanBrabo()[0];
    queue(ev(DAY, { type: 'form', club: c, delta: 6, days: 3, why: 'new owner' }));
    applyMasterDay(w, DAY);
    expect(formDelta(w, c, DAY)).toBe(6);
    expect(formDelta(w, c, '2026-12-08')).toBe(6);
    expect(formDelta(w, c, '2026-12-10')).toBe(0);
    expect(formDelta(w, OWN, DAY)).toBe(0);
  });
  it('news on front makes a lead master story', () => {
    const c = clubsOtherThanBrabo()[0];
    queue(ev(DAY, { type: 'news', where: 'front', headline: 'A big day', text: 'Things happened.', clubs: [c] }),
      ev(DAY, { type: 'news', where: 'club', headline: 'Quiet', text: 'Nothing.', clubs: [c] }));
    applyMasterDay(w, DAY);
    const lead = masterStories().find((s) => s.facts.kind === 'master' && s.facts.headline === 'A big day')!;
    expect(lead.facts).toMatchObject({ lead: true });
    expect(w.news.some((x) => x.kind === 'club' && x.text === 'Quiet. Nothing.' && x.clubId === c)).toBe(true);
  });
  it('rival, storyline and chat are kept as state, stories and lines', () => {
    const c = clubsOtherThanBrabo()[0];
    queue(ev(DAY, { type: 'rival', a: 'brabo', b: c, why: 'old debts' }),
      ev(DAY, { type: 'storyline', id: 's1', action: 'open', title: 'The debt', text: 'It grows.', clubs: [c], people: [] }),
      ev(DAY, { type: 'chat', speaker: 'Dana', text: 'Did you see the news?' }));
    applyMasterDay(w, DAY);
    const m = w.save.master!;
    expect(m.rivalries).toEqual([{ a: OWN, b: c, why: 'old debts', since: DAY }]);
    expect(m.storylines[0]).toMatchObject({ id: 's1', open: true });
    expect(w.chat.at(-1)).toMatchObject({ text: 'Did you see the news?', thread: 'master', lineId: 'master', speaker: { role: 'habit', name: 'Dana' } });
  });
  it('nothing here can touch brabo even if the queue was edited by hand', () => {
    const c = clubsOtherThanBrabo().find((x) => playerAt(x))!;
    const own = playerAt(c);
    queue(
      ev(DAY, { type: 'sack', club: OWN, why: 'x' }),
      ev(DAY, { type: 'sack', club: 'brabo', why: 'x' }),
      ev(DAY, { type: 'transfer', person: own.name, from: OWN, to: c, fee: 1 }),
      ev(DAY, { type: 'injury', person: own.name, club: 'brabo', days: 9, what: 'x' }),
      ev(DAY, { type: 'form', club: 'brabo', delta: 9, days: 9, why: 'x' }),
    );
    const before = { club: own.clubId, banned: own.banned };
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual([false, false, false, false, false]);
    expect(own.clubId).toBe(before.club);
    expect(own.banned).toBe(before.banned);
    expect(formDelta(w, OWN, DAY)).toBe(0);
  });
  it('an empty master changes nothing', () => {
    foldNight(w, DAY, true);
    expect(w.save.master).toBeUndefined();
  });
});

describe('fix wave', () => {
  it('injury and transfer refuse one of the owner’s own people (a habit player or a former one)', () => {
    const [c1, c2] = clubsOtherThanBrabo().filter((c) => playerAt(c));
    const mine = playerAt(c1), former = playerAt(c2);
    mine.habitId = 'steps' as never;
    former.former = true;
    queue(
      ev(DAY, { type: 'injury', person: mine.name, club: c1, days: 60, what: 'x' }),
      ev(DAY, { type: 'injury', person: former.name, club: c2, days: 60, what: 'x' }),
      ev(DAY, { type: 'transfer', person: former.name, from: c2, to: c1, fee: 1 }),
    );
    applyMasterDay(w, DAY);
    expect(log().map((l) => l.ok)).toEqual([false, false, false]);
    expect(log()[0].why).toMatch(/one of yours/);
    expect(mine.banned ?? 0).toBe(0);
    expect(former.banned ?? 0).toBe(0);
    expect(former.clubId).toBe(c2);
  });
  it('a master saved without some fields still applies and counts form', () => {
    const c = clubsOtherThanBrabo()[0];
    w.save.master = { chapter: 1, queue: [ev(DAY, { type: 'form', club: c, delta: 3, days: 2, why: 'x' })] } as never;
    expect(() => applyMasterDay(w, DAY)).not.toThrow();
    expect(formDelta(w, c, DAY)).toBe(3);
    w.save.master = { chapter: 1 } as never;
    expect(formDelta(w, c, DAY)).toBe(0);
    expect(forcedScore(w, DAY, 'league', c, 'x')).toBeUndefined();
  });
  it('a cup score also lands on a play-off match', () => {
    const [h, a2] = clubsOtherThanBrabo();
    queue(ev(DAY, { type: 'score', home: h, away: a2, comp: 'cup', score: [3, 1] }));
    expect(forcedScore(w, DAY, 'playoff', h, a2)).toEqual([3, 1]);
  });
  it('two chapters that reuse an event id on the same day do not overwrite each other', () => {
    const c = clubsOtherThanBrabo()[0];
    const e = (chapter: number): PackEvent => ({ id: 'e1', on: DAY, chapter, move: { type: 'news', where: 'press', headline: 'Same', text: 'Same.', clubs: [c] } });
    const chat = (chapter: number): PackEvent => ({ id: 'e2', on: DAY, chapter, move: { type: 'chat', speaker: 'Dana', text: 'Hi' } });
    queue(e(1), e(2), chat(1), chat(2));
    applyMasterDay(w, DAY);
    expect(masterStories()).toHaveLength(2);
    expect(new Set(w.news.filter((x) => x.id.includes(':master:')).map((x) => x.id)).size).toBe(2);
    expect(new Set(w.chat.filter((x) => x.id.startsWith('master:')).map((x) => x.id)).size).toBe(2);
  });
  it('a loan return carries its chapter', () => {
    const [x, y] = clubsOtherThanBrabo().filter((c) => playerAt(c));
    const p = playerAt(y);
    queue({ id: 'l1', on: DAY, chapter: 4, move: { type: 'loan', person: p.name, from: y, to: x, until: '2026-12-20' } });
    applyMasterDay(w, DAY);
    expect(w.save.master!.queue[0].id).toBe('c4:l1:return');
    expect(w.save.master!.queue[0].chapter).toBe(4);
  });
  it('invented managers whose names are all in another script get different ids', () => {
    const [x, y] = clubsOtherThanBrabo().filter((c) => managerAt(c));
    queue(
      ev(DAY, { type: 'hire', club: x, person: 'Иван Петров', from: 'free' }),
      ev(DAY, { type: 'hire', club: y, person: 'Олег Сидоров', from: 'free' }),
    );
    applyMasterDay(w, DAY);
    const ids = [...w.people.values()].filter((p) => p.id.startsWith('master:mgr:')).map((p) => p.id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id.includes(':') && !id.endsWith(':-'))).toBe(true);
  });
  it('a dry run (probe) does not play the queued moves of tonight', () => {
    const c = clubsOtherThanBrabo()[0];
    queue(ev(DAY, { type: 'form', club: c, delta: 4, days: 3, why: 'x' }));
    w.probe = [];
    foldNight(w, DAY, true);
    expect(w.save.master!.forms).toEqual([]);
    expect(w.save.master!.queue).toHaveLength(1);
  });
  it('expired forms and front entries older than 30 days are dropped, and the log keeps its last 500', () => {
    const c = clubsOtherThanBrabo()[0];
    w.save.master = {
      ...emptyMaster(), chapter: 1,
      forms: [{ club: c, delta: 2, until: '2026-12-01' }, { club: c, delta: 5, until: '2026-12-30' }],
      front: [{ on: '2026-10-01', headline: 'old', text: 'o', clubs: [] }, { on: '2026-12-01', headline: 'new', text: 'n', clubs: [] }],
      log: Array.from({ length: 499 }, (_, i) => ({ chapter: 1, eventId: `l${i}`, on: '2026-12-01', ok: true })),
      queue: [ev(DAY, { type: 'form', club: c, delta: 1, days: 1, why: 'x' }), ev(DAY, { type: 'form', club: c, delta: 1, days: 1, why: 'y' })],
    };
    applyMasterDay(w, DAY);
    const m = w.save.master!;
    expect(m.forms.map((f) => f.delta)).toEqual([5, 1, 1]);
    expect(m.front.map((f) => f.headline)).toEqual(['new']);
    expect(m.log).toHaveLength(500);
    expect(m.log[0].eventId).toBe('l1');
  });
});
