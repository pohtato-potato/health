import { describe, expect, it } from 'vitest';
import {
  awardCardsFor, awardTitle, daysToNextFirst, fillCards, issueMonth, monthName, raceOf, unitWords, uniqueByName,
} from '../../src/football/look/awards';
import type { Fill } from '../../src/football/master/state';
import type { AwardIssue } from '../../src/football/store/tables';

const fill = (subject: string, value: string, detail?: string, on = '2030-03-02'): Fill => ({ field: 'award', subject, value, detail, on, chapter: 1 });
const month = (date: string, awards: AwardIssue['awards'] = []): AwardIssue => ({ date, season: 2, period: 'month', awards });
const season = (date: string, awards: AwardIssue['awards'] = []): AwardIssue => ({ date, season: 2, period: 'season', awards });
const row = (id: string, value: number, habit = false) => ({ id, name: `Name ${id}`, habit, value });

describe('issueMonth', () => {
  it('an issue dated the 1st is for the month before', () => {
    expect(issueMonth(month('2030-03-01'))).toBe('2030-02');
    expect(issueMonth(month('2030-01-01'))).toBe('2029-12');
  });
  it('an issue on another day is for its own month', () => {
    expect(issueMonth(month('2030-03-15'))).toBe('2030-03');
  });
  it('a season issue has no month', () => expect(issueMonth(season('2030-05-30'))).toBeUndefined());
  it('names the month', () => {
    expect(monthName('2030-02')).toBe('February');
    expect(monthName('2029-12')).toBe('December');
  });
});

describe('awardTitle and unitWords', () => {
  it('titles each award for its period', () => {
    expect(awardTitle('player', 'month')).toBe('Player of the month');
    expect(awardTitle('boot', 'month')).toBe('Top scorer of the month');
    expect(awardTitle('boot', 'season')).toBe('Golden Boot');
    expect(awardTitle('goal', 'month')).toBe('Goal of the month');
    expect(awardTitle('manager', 'season')).toBe('Manager of the season');
    expect(awardTitle('young', 'season')).toBe('Young player of the season');
  });
  it('writes the units in words', () => {
    expect(unitWords('boot', 9)).toBe('9 goals');
    expect(unitWords('boot', 1)).toBe('1 goal');
    expect(unitWords('player', 41.2)).toBe('41.2 in match marks');
    expect(unitWords('young', 30)).toBe('30.0 in match marks');
    expect(unitWords('manager', 3.004)).toBe('3 places above expectation');
    expect(unitWords('manager', 1)).toBe('1 place above expectation');
    expect(unitWords('manager', -2.1)).toBe('2 places below expectation');
    expect(unitWords('manager', 0.2)).toBe('as expected');
  });
});

describe('awardCardsFor', () => {
  const awards: AwardIssue['awards'] = [
    { award: 'player', tier: 2, ranked: [row('a', 20)] }, { award: 'player', tier: 1, ranked: [row('b', 30)] },
    { award: 'boot', ranked: [row('c', 9), row('d', 8), row('e', 7), row('f', 6)] },
  ];
  it('a month: the app\'s awards first, then open slots for manager and goal', () => {
    const cards = awardCardsFor(month('2030-03-01', awards), []);
    expect(cards.map((c) => `${c.kind}${c.tier ?? ''}${c.open ? ':open' : ''}`)).toEqual(['player1', 'player2', 'boot', 'manager:open', 'goal:open']);
  });
  it('a season: only the goal slot is open', () => {
    const cards = awardCardsFor(season('2030-05-30', [...awards, { award: 'manager', ranked: [row('m', 3)] }]), []);
    expect(cards.map((c) => c.kind + (c.open ? ':open' : ''))).toEqual(['player', 'player', 'boot', 'manager', 'goal:open']);
  });
  it('keeps the first three ranked: a winner, then second and third', () => {
    const boot = awardCardsFor(month('2030-03-01', awards), []).find((c) => c.kind === 'boot')!;
    expect(boot.winner?.id).toBe('c');
    expect(boot.runnersUp.map((r) => r.id)).toEqual(['d', 'e']);
  });
  it('a fill fills its open slot, by the month it is for', () => {
    const cards = awardCardsFor(month('2030-03-01', awards), [fill('month:2030-02:goal', 'Ada Frost', 'From 25 yards'), fill('month:2030-03:manager', 'Wrong Month')]);
    const goal = cards.find((c) => c.kind === 'goal')!;
    expect(goal.open).toBe(false);
    expect(goal.winner).toMatchObject({ name: 'Ada Frost' });
    expect(goal.why).toBe('From 25 yards');
    expect(cards.find((c) => c.kind === 'manager')!.open).toBe(true);
  });
  it('a fill for a kind the app has awarded does not replace it', () => {
    const cards = awardCardsFor(month('2030-03-01', awards), [fill('month:2030-02:boot', 'Someone Else')]);
    const boot = cards.filter((c) => c.kind === 'boot');
    expect(boot).toHaveLength(1);
    expect(boot[0].winner?.id).toBe('c');
    const withManager = awardCardsFor(season('2030-05-30', [{ award: 'manager', ranked: [row('m', 3)] }]), [fill('season:2:manager', 'Someone Else')]);
    expect(withManager.find((c) => c.kind === 'manager')!.winner?.id).toBe('m');
  });
  it('a fill for a kind the app has not awarded shows beside the rest', () => {
    const cards = awardCardsFor(month('2030-03-01', [{ award: 'boot', ranked: [row('c', 9)] }]), [fill('month:2030-02:young', 'Ada Frost')]);
    expect(cards.find((c) => c.kind === 'young')?.winner?.name).toBe('Ada Frost');
  });
  it('a season\'s goal fill is read by its season number', () => {
    const cards = awardCardsFor(season('2030-05-30'), [fill('season:2:goal', 'Ada Frost')]);
    expect(cards.find((c) => c.kind === 'goal')?.winner?.name).toBe('Ada Frost');
  });
});

describe('fillCards', () => {
  it('a month with no issue gets its own card, newest first, and months with an issue do not', () => {
    const fills = [fill('month:2030-02:goal', 'Ada Frost'), fill('month:2030-01:manager', 'Bo Quill'), fill('month:2030-01:goal', 'Cal Reed'), fill('month:2029-12:goal', 'Dee Marsh')];
    const groups = fillCards(fills, [month('2030-01-01'), month('2030-03-01')]);
    // The 1 Jan issue is for December and the 1 Mar issue for February: only January has no issue.
    expect(groups.map((g) => g.month)).toEqual(['2030-01']);
    expect(groups[0].cards.map((c) => c.kind).sort()).toEqual(['goal', 'manager']);
  });
  it('ignores fills that are not for a month or a season, and keeps only one fill per award', () => {
    const groups = fillCards([fill('nonsense', 'x'), fill('month:2030-02:goal', 'Old', undefined, '2030-03-01'), fill('month:2030-02:goal', 'New', undefined, '2030-03-05')], []);
    expect(groups).toHaveLength(1);
    expect(groups[0].cards[0].winner?.name).toBe('New');
  });
});

describe('uniqueByName', () => {
  it('finds the one id for a name, and nothing when two have it', () => {
    const rows = [{ id: '1', name: 'Ada Frost' }, { id: '2', name: 'Bo Quill' }, { id: '3', name: 'Bo Quill' }];
    expect(uniqueByName(rows, 'Ada Frost')).toBe('1');
    expect(uniqueByName(rows, 'Bo Quill')).toBeUndefined();
    expect(uniqueByName(rows, 'Nobody')).toBeUndefined();
  });
});

describe('raceOf', () => {
  it('the top five by goals, ties by name, with bars out of the leader', () => {
    const race = raceOf([
      { id: '1', name: 'Zed', goals: 5 }, { id: '2', name: 'Abe', goals: 5 }, { id: '3', name: 'Cy', goals: 9 }, { id: '4', name: 'Di', goals: 1 },
      { id: '5', name: 'Ed', goals: 4 }, { id: '6', name: 'Flo', goals: 3 }, { id: '7', name: 'Gus', goals: 0 },
    ]);
    expect(race.map((r) => r.name)).toEqual(['Cy', 'Abe', 'Zed', 'Ed', 'Flo']);
    expect(race[0].share).toBe(1);
    expect(race[1].share).toBeCloseTo(5 / 9);
  });
  it('is empty with no goals', () => expect(raceOf([{ id: '1', name: 'Zed', goals: 0 }])).toEqual([]));
});

describe('daysToNextFirst', () => {
  it('counts to the 1st of next month', () => {
    expect(daysToNextFirst('2030-03-10')).toBe(22);
    expect(daysToNextFirst('2030-03-31')).toBe(1);
    expect(daysToNextFirst('2030-12-15')).toBe(17);
    expect(daysToNextFirst('2030-03-01')).toBe(31);
  });
});
