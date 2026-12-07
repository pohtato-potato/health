import { describe, expect, it } from 'vitest';
import { contrast } from '../../src/football/look/colours';
import {
  arrivedIds, habitNumbers, markArrived, PLATE_WORST, roomSplit, shirtFor, SPEAKER_COLOURS, speakerColours, STAGE_MAX,
} from '../../src/football/look/room';
import type { ChatLine, Speaker } from '../../src/football/story4/types';

const speaker = (name: string, o: Partial<Speaker> = {}): Speaker => ({ role: 'habit', name, ...o });
const line = (id: string, date: string, s: Speaker = speaker('Squats')): ChatLine => ({
  id, date, season: 1, speaker: s, text: `Line ${id}.`, lineId: id, spoils: null, thread: id,
});

describe('speaker colours', () => {
  it('are the eight named colours, each at 4.5:1 or better on the darkest-to-lightest plate', () => {
    expect(SPEAKER_COLOURS).toEqual(['#7fb8ef', '#6fd7a3', '#ff9a6b', '#f08cc0', '#b89cff', '#f2c46d', '#8fdcb6', '#e79a9a']);
    for (const c of SPEAKER_COLOURS) expect(contrast(c, PLATE_WORST)).toBeGreaterThanOrEqual(4.5);
  });
  it('are stable for a speaker, whatever order the others come in', () => {
    const a = [speaker('Waist'), speaker('Steps'), speaker('Breakfast')];
    const one = speakerColours(a), two = speakerColours([...a].reverse());
    for (const s of a) expect(one.get(s.ref ?? s.name)).toBe(two.get(s.ref ?? s.name));
  });
  it('keys on the ref when there is one, so a renamed speaker keeps his colour', () => {
    const before = speakerColours([speaker('Squats', { ref: 'p1' })]).get('p1');
    const after = speakerColours([speaker('Squat jumps', { ref: 'p1' })]).get('p1');
    expect(before).toBe(after);
  });
  it('never share one while colours remain: eight speakers get eight colours, however the hashes fall', () => {
    for (let round = 0; round < 40; round++) {
      const people = Array.from({ length: 8 }, (_, i) => speaker(`Player ${round}-${i}`));
      const m = speakerColours(people);
      expect(new Set(people.map((p) => m.get(p.name))).size).toBe(8);
    }
  });
  it('may repeat only once all eight are in use', () => {
    const people = Array.from({ length: 11 }, (_, i) => speaker(`Nine ${i}`));
    const m = speakerColours(people);
    expect(new Set(people.map((p) => m.get(p.name))).size).toBe(8);
  });
});

describe('the stage', () => {
  it('is the newest day, six lines at most, the latest six; the rest go below', () => {
    const day = Array.from({ length: 8 }, (_, i) => line(`n${i}`, '2026-12-05'));
    const older = [line('o1', '2026-12-04')];
    const { date, stage, below } = roomSplit([...day, ...older]);
    expect(date).toBe('2026-12-05');
    expect(STAGE_MAX).toBe(6);
    expect(stage.map((l) => l.id)).toEqual(['n2', 'n3', 'n4', 'n5', 'n6', 'n7']);
    expect(below.map((l) => l.id)).toEqual(['n0', 'n1', 'o1']);
  });
  it('copes with one line, and with none', () => {
    expect(roomSplit([line('a', '2026-12-05')]).stage).toHaveLength(1);
    expect(roomSplit([])).toEqual({ date: undefined, stage: [], below: [] });
  });
});

describe('shirts', () => {
  const numbers = habitNumbers(['p:b', 'p:a', 'p:c']);
  it('numbers the habit roster in a fixed order, 2 up (no keeper among them)', () => {
    expect([...numbers].sort()).toEqual([['p:a', 2], ['p:b', 3], ['p:c', 4]]);
    expect(habitNumbers(['p:c', 'p:a', 'p:b'])).toEqual(numbers);
  });
  it('gives a rostered habit speaker his number, others a shirt with none, and staff the Brabo crest', () => {
    expect(shirtFor(speaker('A', { ref: 'p:a' }), numbers)).toEqual({ kind: 'shirt', num: 2 });
    expect(shirtFor(speaker('Z', { ref: 'p:zzz' }), numbers)).toEqual({ kind: 'shirt', num: undefined });
    expect(shirtFor(speaker('Pip', { role: 'former', ref: 'p:a' }), numbers)).toEqual({ kind: 'shirt', num: undefined });
    expect(shirtFor(speaker('Mira', { role: 'staff', ref: 'mira' }), numbers)).toEqual({ kind: 'crest' });
  });
});

describe('arrival memory', () => {
  const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
  it('remembers which lines have come in, so a refresh does not bring them in again', () => {
    const s = store();
    expect(arrivedIds(s).size).toBe(0);
    markArrived(['a', 'b'], s);
    expect([...arrivedIds(s)].sort()).toEqual(['a', 'b']);
    markArrived(['c'], s);
    expect(arrivedIds(s).size).toBe(3);
  });
  it('never throws on a missing or broken store', () => {
    expect(arrivedIds(undefined).size).toBe(0);
    expect(arrivedIds({ getItem: () => '{not json', setItem: () => { throw new Error('full'); } }).size).toBe(0);
    expect(() => markArrived(['a'], { getItem: () => null, setItem: () => { throw new Error('full'); } })).not.toThrow();
  });
});
