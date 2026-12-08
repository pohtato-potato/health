import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import { clubOfTalk, moodBand, talkLine, TALK_LINES } from '../../src/football/look/talks';
import { emptyMaster } from '../../src/football/master/state';
import { MOOD_NAME } from '../../src/football/market/market';
import type { FbSave } from '../../src/football/store/tables';

const club = WORLD_CLUBS[3];
const saveWith = (fills: NonNullable<FbSave['master']>['fills']): Pick<FbSave, 'master' | 'lastPlayed'> => ({ master: { ...emptyMaster(), fills }, lastPlayed: '2026-12-10' });
const fill = (subject: string, value: string, on = '2026-12-09') => ({ field: 'line' as const, subject, value, on, chapter: 1 });

describe('the club behind a talk', () => {
  it('comes from the talk id, a plain one or one that starts with sign', () => {
    expect(clubOfTalk(`${club.id}:doku`)).toBe(club.id);
    expect(clubOfTalk(`sign:${club.id}:doku`)).toBe(club.id);
  });
  it('falls back to the club\'s name, and to nothing without a crash', () => {
    expect(clubOfTalk('sign:made-up-key', club.name)).toBe(club.id);
    expect(clubOfTalk('loan-xyz:doku', 'Nobody FC')).toBeUndefined();
    expect(clubOfTalk('', undefined)).toBeUndefined();
    expect(clubOfTalk('::', '')).toBeUndefined();
  });
});

describe('the mood', () => {
  it('has five named steps and three bands', () => {
    expect(MOOD_NAME).toHaveLength(5);
    expect([0, 1, 2, 3, 4].map(moodBand)).toEqual(['low', 'low', 'mid', 'high', 'high']);
    expect(moodBand(9)).toBe('high');
    expect(moodBand(-3)).toBe('low');
  });
});

describe('what was said', () => {
  it('has a bank of at least twelve lines with no figures and no promise the terms do not make', () => {
    const all = Object.values(TALK_LINES).flatMap((band) => Object.values(band).flat());
    expect(all.length).toBeGreaterThanOrEqual(12);
    expect(new Set(all).size).toBe(all.length);
    for (const l of all) {
      expect(l).not.toMatch(/\d|€|euro|million|fee|price|wage|promise|guarantee|minutes|every match|starts|days|season/i);
      expect(l.length).toBeGreaterThan(10);
    }
  });
  it('is the club\'s own filled line on round one, and the bank otherwise', () => {
    const save = saveWith([fill(club.id, 'He is not for sale cheaply, and you know it.')]);
    expect(talkLine({ save, club: club.id, talk: 't', round: 1, mood: 2 })).toBe('He is not for sale cheaply, and you know it.');
    const later = talkLine({ save, club: club.id, talk: 't', round: 2, mood: 2, lastHit: true });
    expect(later).not.toBe('He is not for sale cheaply, and you know it.');
    expect(TALK_LINES.hit.mid).toContain(later);
  });
  it('ignores a fill that has not played yet, or one for another club, or no club at all', () => {
    const save = saveWith([fill(club.id, 'Not yet.', '2026-12-20'), fill(WORLD_CLUBS[4].id, 'Another club.')]);
    expect(TALK_LINES.open.mid).toContain(talkLine({ save, club: club.id, talk: 't', round: 1, mood: 2 }));
    expect(TALK_LINES.open.mid).toContain(talkLine({ save, club: undefined, talk: 't', round: 1, mood: 2 }));
    expect(TALK_LINES.open.low).toContain(talkLine({ save: undefined, club: club.id, talk: 't', round: 1, mood: 0 }));
  });
  it('follows the last reply, hit or missed, and the mood', () => {
    const base = { save: undefined, club: club.id, talk: 't', round: 2 };
    expect(TALK_LINES.hit.high).toContain(talkLine({ ...base, mood: 4, lastHit: true }));
    expect(TALK_LINES.miss.low).toContain(talkLine({ ...base, mood: 1, lastHit: false }));
    expect(TALK_LINES.open.mid).toContain(talkLine({ ...base, mood: 2 }));
  });
  it('is the same line for the same talk and round, whenever it is drawn', () => {
    const a = talkLine({ save: undefined, club: club.id, talk: 'x:y', round: 2, mood: 3, lastHit: false });
    const b = talkLine({ save: undefined, club: club.id, talk: 'x:y', round: 2, mood: 3, lastHit: false });
    expect(a).toBe(b);
  });
});
