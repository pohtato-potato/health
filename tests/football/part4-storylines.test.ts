import { describe, expect, it } from 'vitest';
import { addDays } from '../../src/domain/dates';
import type { SetEntry, Settings } from '../../src/domain/types';
import { loggedOn } from '../../src/football/globe/duty';
import type { FbPlayer, PlayerKind } from '../../src/football/players/types';
import type { Health } from '../../src/football/store/gather';
import { bestsOn, habitIndex } from '../../src/football/story4/habits';
import { storylinesDay, streakOf } from '../../src/football/story4/storylines';
import type { Storyline } from '../../src/football/story4/types';

const day = (n: number) => addDays('2026-01-01', n);
const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, n) => day(from + n));

const kinds = {
  exercise: true, real: true, steps: true, 'big-days': true, commuter: true,
  'long-walk': true, 'route-walker': true, calories: true, protein: true, meal: true,
  habit: true, 'weigh-in': true, waist: true, trend: true, hours: true, bedtime: true, rested: true,
} satisfies Record<PlayerKind, true>;

const player = (id: string, kind: PlayerKind = 'exercise', extra: Partial<FbPlayer> = {}): FbPlayer => ({
  id, name: id, kind, unit: 'Power', art: '', signed: day(0), status: 'squad',
  overall: 60, on: day(59), best: 60, bestOn: day(0), card: { tier: 'bronze', step: 1 },
  versions: [], moments: [], apps: 0, goals: 0, saves: 0, seasons: [], limitBreaks: [], ...extra,
});

const set = (date: string, exerciseId: string, extra: Partial<SetEntry> = {}): SetEntry => ({
  id: `${date}:${exerciseId}`, sessionId: date, date, session: 'A', exerciseId,
  exercise: 'Rows', setNo: 1, side: 'both', loadKg: 20, reps: 10, at: 0, ...extra,
});

const health = (extra: Partial<Health> = {}): Health => ({
  settings: { checklist: [{ id: 'brush', name: 'Brush', active: true, slots: ['AM', 'PM'] }] } as Settings,
  days: new Map(), sessions: [], kcal: new Map(), measures: [], sets: [], meals: new Map(),
  walks: [], routes: [], ...extra,
});

describe('habit data', () => {
  it('agrees with loggedOn for every kind across 60 days, including sick and missing days', () => {
    const refs = { exercise: { ref: 'row', refs: ['old-row', 'row'] }, habit: { ref: 'brush' }, meal: { ref: 'lunch' } };
    const players = (Object.keys(kinds) as PlayerKind[]).map((kind) =>
      player(kind, kind, refs[kind as keyof typeof refs]));
    const dates = days(0, 60);
    const h = health({
      days: new Map(dates.flatMap((date, n) => n % 7 === 6 ? [] : [[date, {
        date,
        ...(n % 11 === 0 ? { status: 'sick' as const } : {}),
        steps: n % 3 === 0 ? 20000 : 0,
        stepsEstimated: n % 5 === 0,
        weightKg: n % 4 === 0 ? 70 : undefined,
        sleep: n % 2 === 0 ? { asleep: 1320, woke: 420, rested: n % 4 === 0 ? 0 : undefined } : undefined,
        ticks: { [n % 4 === 1 ? 'brush:1' : 'brush:2']: 0 },
      }]])),
      sets: dates.filter((_, n) => n % 2 === 0).map((d, n) => set(d, n % 2 === 0 ? 'old-row' : 'row')),
      kcal: new Map(dates.map((d, n) => [d, { kcal: 0, protein: 0, n: n % 3 }])),
      meals: new Map(dates.filter((_, n) => n % 3 === 0).map((d) => [d, { lunch: { kcal: 0, protein: 0 } }])),
      measures: dates.map((date, n) => ({ date, waist: n % 2 === 0 ? 80 : undefined })),
      walks: dates.map((date, n) => ({ date, km: n % 3 === 0 ? 20 : 0 })),
      routes: [{ id: 'ridge', spans: [{ from: day(3), to: day(16) }, { from: day(24) }] }],
    });
    const indexed = habitIndex(h, new Set(players));
    for (const p of players) {
      expect([...indexed.get(p.id)!].sort(), p.id).toEqual(dates.filter((date) => loggedOn(h, p, date)));
    }
    expect(indexed.get('exercise')!.has(day(0))).toBe(false);
    expect(indexed.get('route-walker')!.has(day(100))).toBe(true);
  });

  it('maps strict day records and unskipped record sets to the qualifying players', () => {
    const h = health({
      days: new Map([
        [day(0), { date: day(0), steps: 10000, sleep: { asleep: 1380, woke: 360 } }],
        [day(1), { date: day(1), steps: 15000, sleep: { asleep: 1320, woke: 420 } }],
        [day(2), { date: day(2), steps: 15000, sleep: { asleep: 1320, woke: 420 } }],
      ]),
      kcal: new Map([
        [day(0), { kcal: 1000, protein: 80, n: 1 }],
        [day(1), { kcal: 2000, protein: 100, n: 1 }],
        [day(2), { kcal: 3000, protein: 100.4, n: 1 }],
      ]),
      sets: [set(day(1), 'old-row', { mark: '!!' }), set(day(1), 'press', { mark: '!!', skipped: true })],
    });
    const players = [
      ...(Object.keys(kinds) as PlayerKind[]).filter((k) => k !== 'exercise').map((k) => player(k, k)),
      player('Rows', 'exercise', { ref: 'row', refs: ['old-row', 'row'] }),
      player('Press', 'exercise', { ref: 'press' }),
    ];
    expect(bestsOn(h, players, day(0))).toEqual(new Set());
    expect(bestsOn(h, players, day(1))).toEqual(
      new Set(['Rows', 'steps', 'big-days', 'hours', 'bedtime', 'rested', 'protein']),
    );
    expect(bestsOn(h, players, day(2))).toEqual(new Set());
  });
});

const night = (
  n: number, prev: Storyline[] = [], extra: Partial<Parameters<typeof storylinesDay>[1]> = {},
) => storylinesDay(prev, {
  date: day(n), players: [player('Rows')], logged: new Map(), bests: new Set(),
  fourth: { Power: 60, Pace: 60, Fuel: 60, Rest: 60, Routine: 60, Shape: 60 },
  fourBefore: new Set(), fourNow: new Set(), ...extra,
});

describe('storyline beats', () => {
  it('opens at five, marks ten, twenty and thirty, then ends on the break', () => {
    const logged = new Map([['Rows', new Set(days(0, 30))]]);
    expect(streakOf(logged.get('Rows')!, day(4))).toBe(5);
    expect(streakOf(logged.get('Rows')!, day(30))).toBe(0);
    expect(night(3, [], { logged }).beats).toEqual([]);
    expect(night(5, [], { logged }).beats).toEqual([]);
    const first = night(4, [], { logged });
    expect(first.beats).toEqual([{ habitId: 'Rows', line: 'streak', beat: 'open', n: 5, weight: 35 }]);
    expect(first.lines[0]).toMatchObject({ id: `Rows:streak:${day(4)}`, open: true, heat: 1 });
    expect(night(5, first.lines, { logged }).beats).toEqual([]);
    let lines = first.lines;
    for (const n of [10, 20, 30]) {
      const next = night(n - 1, lines, { logged });
      expect(next.beats).toEqual([{ habitId: 'Rows', line: 'streak', beat: 'milestone', n, weight: 30 + n }]);
      lines = next.lines;
    }
    const next = night(30, lines, { logged });
    expect(next.beats[0]).toMatchObject({ line: 'streak', beat: 'ended', weight: 25 });
    expect(next.lines[0].open).toBe(false);
    expect(first.lines[0].open).toBe(true);
  });

  it('opens below half of the prior four-week mean and closes on the way back', () => {
    const logged = new Map([['Rows', new Set([
      ...[0, 7, 14, 21].flatMap((n) => days(n, 4)), day(33), ...days(36, 4),
    ])]]);
    const dip = night(34, [], { logged });
    expect(dip.beats).toEqual([{ habitId: 'Rows', line: 'slump', beat: 'open', weight: 35 }]);
    expect(night(35, dip.lines, { logged }).beats).toEqual([]);
    const back = night(39, dip.lines, { logged });
    expect(back.beats[0]).toMatchObject({ line: 'slump', beat: 'back', weight: 45 });
    expect(back.lines[0].open).toBe(false);
  });

  it('closes a one-beat best on the same night and ignores ineligible players', () => {
    const bests = new Set(['Rows', 'Press', 'Carries']);
    const players = [player('Rows'), player('Press', 'exercise', { status: 'left' }), player('Carries', 'exercise', { status: 'academy' })];
    const result = night(0, [], { bests, players });
    expect(result.beats).toEqual([{ habitId: 'Rows', line: 'best', beat: 'open', weight: 50 }]);
    expect(result.lines).toEqual([expect.objectContaining({ kind: 'best', from: day(0), last: day(0), open: false })]);
  });

  it('marks a reserve closing once and taking a place only upon entering the four', () => {
    const reserve = player('Rows', 'exercise', { status: 'reserve', overall: 59 });
    const first = night(0, [], { players: [reserve] });
    expect(first.beats[0]).toMatchObject({ line: 'pushing', beat: 'closing' });
    expect(night(1, first.lines, { players: [reserve] }).beats).toEqual([]);
    const players = [{ ...reserve, status: 'squad' as const, overall: 60 }];
    const fourNow = new Set([reserve.id]);
    const next = night(2, first.lines, { players, fourNow });
    expect(next.beats[0]).toMatchObject({ line: 'pushing', beat: 'took', weight: 55 });
    expect(next.lines[0].open).toBe(false);
    expect(night(3, next.lines, { players, fourNow, fourBefore: fourNow }).beats).toEqual([]);
  });

  it('opens an arrival on the signing date and settles it after fourteen days', () => {
    const players = [player('Neri Vale', 'real', { realId: 'neri', signed: day(5) })];
    expect(night(6, [], { players }).beats).toEqual([]);
    const first = night(5, [], { players });
    expect(first.beats[0]).toMatchObject({ line: 'arrival', beat: 'open', weight: 40 });
    expect(night(18, first.lines, { players }).beats).toEqual([]);
    const next = night(19, first.lines, { players });
    expect(next.beats[0]).toMatchObject({ line: 'arrival', beat: 'settled', weight: 40 });
    expect(next.lines[0].open).toBe(false);
  });

  it('counts only recent beats as heat and closes the newest of the coolest lines quietly', () => {
    const players = Array.from({ length: 5 }, (_, n) => player(`Row ${n}`));
    const starts = [0, 1, 2, 11, 12];
    const logged = new Map(players.map((p, n) => [p.id, new Set(days(starts[n], 25))]));
    let lines: Storyline[] = [];
    for (const [n, start] of starts.entries()) {
      const next = night(start + 4, lines, { players, logged });
      expect(next.lines.filter((line) => line.open)).toHaveLength(Math.min(n + 1, 4));
      expect(next.beats.every((beat) => beat.beat !== 'ended')).toBe(true);
      lines = next.lines;
    }
    expect(lines.find((line) => line.habitId === players[2].id)).toMatchObject({ open: false, heat: 0 });
    expect(lines.slice(0, 2).map((line) => line.habitId)).toEqual([players[3].id, players[4].id]);
  });

  it('does not announce the same reserve again after its line is quietly closed', () => {
    const players = Array.from({ length: 5 }, (_, n) =>
      player(`Row ${n}`, 'exercise', { status: 'reserve', overall: 59 }));
    const first = night(0, [], { players });
    expect(first.lines.filter((line) => line.open)).toHaveLength(4);
    expect(night(1, first.lines, { players }).beats).toEqual([]);
  });

  it('reopens a slump closed by the cap quietly while it still holds, and announces a later one afresh', () => {
    const logged = new Map([['Rows', new Set([
      ...[0, 7, 14, 21].flatMap((n) => days(n, 4)), day(33), ...days(36, 4),
    ])]]);
    const dip = night(34, [], { logged });
    const capped = dip.lines.map((line) => ({ ...line, open: false }));
    const again = night(35, capped, { logged });
    expect(again.beats).toEqual([]);
    expect(again.lines.filter((line) => line.kind === 'slump')).toEqual([
      expect.objectContaining({ id: capped[0].id, open: true, last: day(35) }),
    ]);
    const later = night(45, capped, { logged });
    expect(later.beats).toEqual([{ habitId: 'Rows', line: 'slump', beat: 'open', weight: 35 }]);
  });

  it('still settles an arrival whose line the cap closed', () => {
    const players = [player('Neri Vale', 'real', { realId: 'neri', signed: day(5) })];
    const first = night(5, [], { players });
    const capped = first.lines.map((line) => ({ ...line, open: false }));
    const next = night(19, capped, { players });
    expect(next.beats[0]).toMatchObject({ line: 'arrival', beat: 'settled' });
  });

  it('closes a push quietly when the gap to fourth grows past two and does not announce it again', () => {
    const reserve = player('Rows', 'exercise', { status: 'reserve', overall: 59 });
    const first = night(0, [], { players: [reserve] });
    const behind = night(1, first.lines, { players: [{ ...reserve, overall: 50 }] });
    expect(behind.beats).toEqual([]);
    expect(behind.lines[0]).toMatchObject({ kind: 'pushing', open: false });
    expect(night(2, behind.lines, { players: [reserve] }).beats).toEqual([]);
  });

  it('drops closed lines older than thirty-five days but keeps the newest push of each habit', () => {
    const line = (id: string, kind: Storyline['kind'], from: number, habitId = 'Rows'): Storyline => ({
      id, habitId, kind, from: day(from), last: day(from), beats: [day(from)], open: false, heat: 0,
    });
    const prev = [
      line('a', 'streak', 10), line('b', 'pushing', 12), line('c', 'pushing', 20), line('d', 'best', 80),
      line('e', 'pushing', 15, 'Press'),
    ];
    const ids = night(90, prev, { players: [player('Rows'), player('Press')] }).lines.map((l) => l.id);
    expect(ids.sort()).toEqual(['c', 'd', 'e']);
  });
});
