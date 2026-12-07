import { daysBetween } from '../../domain/dates';
import type { Fill } from '../master/state';
import type { AwardIssue } from '../store/tables';

/** Pure helpers for the Awards page (board 12). Nothing here reads the database. */

export type CardKind = 'player' | 'boot' | 'young' | 'manager' | 'goal';
const KINDS: readonly CardKind[] = ['player', 'boot', 'young', 'manager', 'goal'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The month an issue is for: an issue dated the 1st is for the month before; a season issue is for no month. */
export function issueMonth(issue: Pick<AwardIssue, 'date' | 'period'>): string | undefined {
  if (issue.period !== 'month') return undefined;
  const [y, m, d] = issue.date.split('-').map(Number);
  if (d !== 1) return issue.date.slice(0, 7);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** "2030-02" as "February". */
export const monthName = (ym: string): string => MONTHS[Number(ym.slice(5, 7)) - 1] ?? ym;

const TITLE: Record<CardKind, [string, string]> = {
  player: ['Player of the month', 'Player of the season'],
  boot: ['Top scorer of the month', 'Golden Boot'],
  young: ['Young player of the month', 'Young player of the season'],
  manager: ['Manager of the month', 'Manager of the season'],
  goal: ['Goal of the month', 'Goal of the season'],
};
export const awardTitle = (kind: CardKind, period: 'month' | 'season'): string => TITLE[kind][period === 'month' ? 0 : 1];

/** A ranked value in words. Match marks are explained once on the page, places once under the manager. */
export function unitWords(kind: Exclude<CardKind, 'goal'>, value: number): string {
  if (kind === 'boot') return `${value} ${value === 1 ? 'goal' : 'goals'}`;
  if (kind === 'manager') {
    const n = Math.round(value);
    return n === 0 ? 'as expected' : `${Math.abs(n)} ${Math.abs(n) === 1 ? 'place' : 'places'} ${n > 0 ? 'above' : 'below'} expectation`;
  }
  return `${value.toFixed(1)} in match marks`;
}

export interface Winner { id?: string; name: string; habit: boolean; value?: number }
export interface AwardCardModel {
  key: string;
  kind: CardKind;
  tier?: number;
  title: string;
  /** No winner yet: an open slot. */
  open: boolean;
  winner?: Winner;
  /** Second and third. */
  runnersUp: Winner[];
  /** One line on why, from a fill. */
  why?: string;
  fromFill: boolean;
}

const SUBJECT = /^(?:month:(\d{4}-\d{2})|season:(\d+)):(player|boot|young|manager|goal)$/;

/** The newest `award` fill with this exact subject. */
const latest = (fills: Fill[], subject: string): Fill | undefined =>
  fills.filter((f) => f.field === 'award' && f.subject === subject).reduce<Fill | undefined>((b, f) => (!b || f.on >= b.on ? f : b), undefined);

const filled = (period: 'month' | 'season', kind: CardKind, key: string, f: Fill): AwardCardModel =>
  ({ key, kind, title: awardTitle(kind, period), open: false, winner: { name: f.value, habit: false }, runnersUp: [], why: f.detail, fromFill: true });

/**
 * The cards of one issue. The app's own awards come first (players by division, then the rest in order); then, for each
 * kind the app has not awarded, the storymaster's fill, or an open slot where the page keeps one (a month: manager and
 * goal; a season: goal). A fill never replaces what the app awarded.
 */
export function awardCardsFor(issue: AwardIssue, fills: Fill[]): AwardCardModel[] {
  const period = issue.period;
  const prefix = period === 'month' ? `month:${issueMonth(issue)}:` : `season:${issue.season}:`;
  const rank = (k: CardKind) => KINDS.indexOf(k);
  const own = [...issue.awards].sort((a, b) => rank(a.award) - rank(b.award) || (a.tier ?? 0) - (b.tier ?? 0));
  const cards: AwardCardModel[] = own.map((a) => {
    const [first, ...rest] = a.ranked;
    const win = (r: AwardIssue['awards'][number]['ranked'][number]): Winner => ({ id: r.id, name: r.name, habit: r.habit, value: r.value });
    return {
      key: `${a.award}:${a.tier ?? ''}`, kind: a.award, tier: a.tier, title: awardTitle(a.award, period), open: !first,
      winner: first && win(first), runnersUp: rest.slice(0, 2).map(win), fromFill: false,
    };
  });
  const have = new Set<CardKind>(own.map((a) => a.award));
  const slots: CardKind[] = period === 'month' ? ['manager', 'goal'] : ['goal'];
  for (const kind of KINDS) {
    if (have.has(kind)) continue;
    const f = latest(fills, `${prefix}${kind}`);
    if (f) cards.push(filled(period, kind, `fill:${kind}`, f));
    else if (slots.includes(kind)) cards.push({ key: `open:${kind}`, kind, title: awardTitle(kind, period), open: true, runnersUp: [], fromFill: false });
  }
  return cards;
}

export interface FillGroup { key: string; month?: string; season?: number; cards: AwardCardModel[] }

/**
 * Fills for a month (or a season) that has no issue of its own: one group each, newest first. A month an issue covers
 * is shown inside that issue instead.
 */
export function fillCards(fills: Fill[], issues: AwardIssue[]): FillGroup[] {
  const coveredMonths = new Set(issues.map(issueMonth).filter((m): m is string => !!m));
  const coveredSeasons = new Set(issues.filter((i) => i.period === 'season').map((i) => i.season));
  const groups = new Map<string, FillGroup>();
  for (const f of fills) {
    const m = f.field === 'award' ? SUBJECT.exec(f.subject) : null;
    if (!m) continue;
    const [, month, season, kind] = m as unknown as [string, string | undefined, string | undefined, CardKind];
    if (month ? coveredMonths.has(month) : coveredSeasons.has(Number(season))) continue;
    const key = month ? `month:${month}` : `season:${season}`;
    const group = groups.get(key) ?? { key, month, season: season ? Number(season) : undefined, cards: [] };
    const subject = month ? `month:${month}:${kind}` : `season:${season}:${kind}`;
    if (group.cards.some((c) => c.kind === kind)) { groups.set(key, group); continue; }
    const newest = latest(fills, subject)!;
    group.cards.push(filled(month ? 'month' : 'season', kind, `fill:${kind}`, newest));
    groups.set(key, group);
  }
  const order = (g: FillGroup) => (g.month ? `1${g.month}` : `0${String(g.season).padStart(6, '0')}`);
  const rank = (k: CardKind) => KINDS.indexOf(k);
  return [...groups.values()]
    .map((g) => ({ ...g, cards: g.cards.sort((a, b) => rank(a.kind) - rank(b.kind)) }))
    .sort((a, b) => order(b).localeCompare(order(a)));
}

/** The one id with this name, or nothing when nobody or more than one has it: a name alone is only a link when sure. */
export function uniqueByName(rows: { id: string; name: string }[], name: string): string | undefined {
  const same = rows.filter((r) => r.name === name);
  return same.length === 1 ? same[0].id : undefined;
}

export const RACE_SIZE = 5;
export interface RaceRow { id: string; name: string; goals: number }
/** The top five by goals, ties by name, each with its bar as a share of the leader's goals. Players with none are left out. */
export function raceOf<T extends RaceRow>(rows: T[]): (T & { share: number })[] {
  const top = rows.filter((r) => r.goals > 0).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name)).slice(0, RACE_SIZE);
  const lead = top[0]?.goals ?? 1;
  return top.map((r) => ({ ...r, share: r.goals / lead }));
}

/** Days from `today` to the 1st of next month (on the 1st itself, to the 1st after). */
export function daysToNextFirst(today: string): number {
  const [y, m] = today.split('-').map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return daysBetween(today, next);
}
