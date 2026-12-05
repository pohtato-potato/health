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

  it('can answer the current result with a line about the previous meeting', () => {
    const callback = 'Last time: 1–1 at Fern Vale.';
    const lines = chatDay([{ ...match, callback }], opts);
    expect(lines[1]).toMatchObject({ text: callback, spoils: match.spoils });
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

  it('skips a weighted event with no eligible opener without promoting the third event', () => {
    const used = CHAT_BANK.filter((def) => def.on === 'match').map(({ id }) => ({ id, date }));
    const lines = chatDay([best('Press', 40), best('Rows'), match], { ...opts, used });
    expect(lines[0].speaker.name).toBe('Rows');
    expect(new Set(lines.map((line) => line.thread))).toEqual(new Set([`${date}:t1`]));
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
