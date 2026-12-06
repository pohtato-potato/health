import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import { CHAT_BANK } from '../../src/football/data/chat';
import { chatDay, type ChatEvent } from '../../src/football/story4/chat';
import type { Beat } from '../../src/football/story4/types';

const date = '2026-03-01';
const opts: Parameters<typeof chatDay>[1] = {
  date, season: 2, seed: 20, used: [],
  cast: {
    teammates: [{ role: 'habit', name: 'Rows' }, { role: 'habit', name: 'Press' }, { role: 'habit', name: 'Carries' }],
    staff: [{ role: 'staff', name: 'Lio Vale', ref: 'scout' }],
    captain: { role: 'captain', name: 'Steps' },
  },
};
const match: ChatEvent = {
  kind: 'match', matchId: 'match-20', opp: 'Fern Vale', score: [2, 1], result: 'W',
  comp: 'league', weight: 60, spoils: 'match-20',
};
const best = (name: string, weight = 50): ChatEvent => ({
  kind: 'beat', beat: { habitId: name.toLowerCase(), line: 'best', beat: 'open', weight }, name, weight, spoils: null,
});

describe('dressing-room chat', () => {
  it('leaves a quiet day empty', () => {
    expect(chatDay([], opts)).toEqual([]);
  });

  it('gives the two heaviest of five events short exchanges in order', () => {
    const events = [best('Carries', 20), best('Rows'), best('Press', 30), match, best('Steps', 10)];
    const lines = chatDay(events, opts);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines.length).toBeLessThanOrEqual(6);
    const threads = [...new Set(lines.map((line) => line.thread))];
    expect(threads).toHaveLength(2);
    expect(lines[0]).toMatchObject({ date, season: 2, spoils: match.spoils });
    const [opener, ...replies] = lines.filter((line) => line.thread === threads[1]);
    expect(opener.speaker).toMatchObject({ role: 'habit', name: 'Rows' });
    expect(replies.length).toBeGreaterThan(0);
    expect(replies.every((line) => line.speaker.name !== 'Rows')).toBe(true);
    expect(new Set(lines.map((line) => line.lineId)).size).toBe(lines.length);
    expect(lines.every((line, n) => line.id === `${date}:chat:${n}`)).toBe(true);
  });

  it('excludes a line used ten days ago and can reuse it after thirty-one days', () => {
    const events = [best('Rows')];
    const original = chatDay(events, opts);
    const id = original[0].lineId;
    const used = (n: number) => [{ id, date: addDays(date, -n) }];
    const fresh = chatDay(events, { ...opts, used: used(10) });
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.some((line) => line.lineId === id)).toBe(false);
    expect(chatDay(events, { ...opts, used: used(31) })).toEqual(original);
  });

  it('inherits match spoilers on every line and formats the Brabo-first score', () => {
    const lines = chatDay([match], opts);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0].text).toContain('2–1');
    expect(lines.every((line) => line.spoils === 'match-20')).toBe(true);
  });

  it('says a defeat winner-first, as football talk does', () => {
    const lost: ChatEvent = { ...match, score: [1, 2], result: 'L' };
    const lines = chatDay([lost], opts);
    expect(lines[0].text).toContain('2–1');
    expect(lines[0].text).not.toContain('1–2');
  });

  it('can answer the current result with a line about the previous meeting', () => {
    const callback = 'Last time: 1–1 at Fern Vale.';
    const lines = chatDay([{ ...match, callback }], opts);
    expect(lines[1]).toMatchObject({ text: expect.stringContaining(callback), spoils: match.spoils });
    expect(lines[1].lineId).toMatch(/^match-callback/);
    expect(lines[1].speaker.name).not.toBe(lines[0].speaker.name);
  });

  it('is deterministic and breaks ties by event kind, then name', () => {
    const events = [match, best('Rows', 60), best('Press', 60)];
    const lines = chatDay(events, opts);
    expect(lines[0].speaker.name).toBe('Press');
    expect(lines.every((line) => line.spoils === null)).toBe(true);
    expect(chatDay(events, opts)).toEqual(lines);
    expect(chatDay(events.slice().reverse(), opts)).toEqual(lines);
  });

  it('gives the slot of an event with no available opener to the next one', () => {
    const used = CHAT_BANK.filter((def) => def.on === 'match').map(({ id }) => ({ id, date }));
    const lines = chatDay([best('Press', 40), best('Rows'), match, best('Steps', 10)], { ...opts, used });
    expect(lines[0].speaker.name).toBe('Rows');
    expect(lines.every((line) => line.spoils === null)).toBe(true);
    expect(new Set(lines.map((line) => line.thread))).toEqual(new Set([`${date}:t0`, `${date}:t1`]));
    expect(lines.filter((line) => line.thread === `${date}:t1`)[0].speaker.name).toBe('Press');
  });

  it('keeps a line on every one of twenty nights for each frequent kind', () => {
    const events: Record<string, (n: number) => ChatEvent> = {
      match: (n) => ({ ...match, matchId: `m${n}`, spoils: `m${n}` }),
      staff: () => ({ kind: 'staff', id: 'scout', name: 'Lio Vale', role: 'scout', text: 'Two names to watch.', weight: 50, spoils: null }),
      mentor: () => ({ kind: 'mentor', mentor: 'Pep', name: 'Rows', done: true, weight: 40, spoils: null }),
      'former-goal': () => ({ kind: 'former-goal', name: 'Old Hand', club: 'Fern Vale', weight: 40, spoils: null }),
      ...Object.fromEntries((['streak', 'slump', 'pushing'] as const).map((line) => [line, () => ({
        kind: 'beat', name: 'Rows', weight: 40, spoils: null,
        beat: { habitId: 'rows', line, beat: line === 'pushing' ? 'closing' : 'open', n: 5, weight: 40 },
      } as ChatEvent)])),
    };
    for (const [kind, make] of Object.entries(events)) {
      const used: { id: string; date: string }[] = [];
      for (let n = 0; n < 20; n++) {
        const day = addDays(date, n);
        const lines = chatDay([make(n)], { ...opts, date: day, seed: 100 + n, used });
        expect(lines.length, `${kind} night ${n}`).toBeGreaterThan(0);
        used.push(...lines.map(({ lineId }) => ({ id: lineId, date: day })));
      }
    }
  });

  it('gives four legends in thirty days their three-line threads, repeating a reply if it must', () => {
    const used: { id: string; date: string }[] = [];
    for (const [n, name] of ['Alder', 'Birch', 'Cedar', 'Dune', 'Elm'].entries()) {
      const day = addDays(date, n * 5);
      const lines = chatDay([{ kind: 'legend', id: name.toLowerCase(), name, real: false, weight: 95, spoils: null }],
        { ...opts, date: day, seed: 7 + n, used });
      expect(lines, name).toHaveLength(3);
      used.push(...lines.map(({ lineId }) => ({ id: lineId, date: day })));
    }
    const replied = CHAT_BANK.filter((def) => def.on === 'legend' && !def.reply).map(({ id }) => ({ id, date }));
    const again = chatDay([{ kind: 'legend', id: 'fir', name: 'Fir', real: false, weight: 95, spoils: null }], { ...opts, used: replied });
    expect(again).toHaveLength(3);
  });

  it('keeps every frequent opener group at six openers or more and four replies or more', () => {
    const frequent = (def: (typeof CHAT_BANK)[number]) =>
      def.on === 'beat' ? ['streak', 'slump', 'pushing'].includes(def.line ?? '') : ['match', 'staff', 'mentor', 'former-goal'].includes(def.on);
    const groups = new Map<string, { openers: number; replies: number }>();
    for (const def of CHAT_BANK.filter((d) => d.reply && frequent(d))) {
      const own = def.reply!.filter((id) => !id.startsWith('match-callback'));
      const key = own.join();
      const g = groups.get(key) ?? { openers: 0, replies: own.length };
      g.openers++;
      groups.set(key, g);
    }
    expect(groups.size).toBeGreaterThanOrEqual(12);
    for (const [key, g] of groups) {
      expect(g.openers, key).toBeGreaterThanOrEqual(6);
      expect(g.replies, key).toBeGreaterThanOrEqual(4);
    }
    expect(CHAT_BANK.filter((d) => d.id.startsWith('match-callback')).length).toBeGreaterThanOrEqual(3);
  });

  it('bank never addresses the owner', () => {
    for (const def of CHAT_BANK) {
      expect(def.text, def.id).not.toMatch(/\b(?:you|your|you['’]re)\b|\?/i);
      if (def.line === 'slump' && def.beat === 'open') expect(def.wayBack, def.id).toBe(true);
    }
  });

  it('has at least three lines for every event and every emitted storyline beat', () => {
    const kinds: ChatEvent['kind'][] = [
      'beat', 'mentor', 'staff', 'captain', 'near-legend', 'legend', 'former-goal', 'match', 'old-self', 'era',
    ];
    const beats: [Beat['line'], Beat['beat']][] = [
      ['streak', 'open'], ['streak', 'milestone'], ['streak', 'ended'], ['slump', 'open'], ['slump', 'back'],
      ['best', 'open'], ['pushing', 'closing'], ['pushing', 'took'], ['arrival', 'open'], ['arrival', 'settled'],
    ];
    for (const kind of kinds) {
      expect(CHAT_BANK.filter((def) => def.on === kind).length, kind).toBeGreaterThanOrEqual(3);
    }
    for (const [line, beat] of beats) {
      expect(CHAT_BANK.filter((def) => def.line === line && def.beat === beat).length, `${line}:${beat}`).toBeGreaterThanOrEqual(3);
    }
  });
});
