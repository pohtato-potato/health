import { addDays, type DayKey } from '../../domain/dates';
import { WORLD_PRESS } from '../data/worldPress';
import { hashSeed } from '../rng';
import type { Story, StoryFacts, StoryKind } from './types';

export type Nearness = 'brabo' | 'former' | 'division' | 'nemesis' | 'top' | 'rest';

export interface NearnessContext {
  braboTier: number;
  nextOpp?: string;
  nemesis?: string;
  rivals: string[];
  tierOf: Record<string, number>;
  habitPeople: Set<string>;
  formerPeople?: ReadonlySet<string>;
}

export interface Headline {
  id: string;
  date: DayKey;
  kind: StoryKind;
  subjects: string[];
}

export const subjectsOf = (s: Story): string[] => [...s.subjects.clubs, ...s.subjects.people, ...s.subjects.habits];

const isBrabo = (id: string) => id === 'bra' || id === 'brabo';

export function nearnessOf(s: Story, ctx: NearnessContext): Nearness {
  const { clubs, habits, people } = s.subjects;
  if (s.kind === 'loan-out' || s.kind === 'facing') return 'former';
  if (clubs.some(isBrabo) || ['loan-in', 'breakthrough', 'signed', 're-tied', 'mentor'].includes(s.kind)) return 'brabo';
  if (people.some((id) => ctx.formerPeople?.has(id))) return 'former';
  if (habits.some((id) => ctx.habitPeople.has(id))) return 'brabo';
  if (people.some((id) => ctx.habitPeople.has(id))) return 'former';
  if (clubs.some((id) => id === ctx.nextOpp || ctx.tierOf[id] === ctx.braboTier)) return 'division';
  if (subjectsOf(s).some((id) => id === ctx.nemesis) || clubs.some((id) => ctx.rivals.includes(id))) return 'nemesis';
  return clubs.some((id) => ctx.tierOf[id] === 1) ? 'top' : 'rest';
}

const BONUS: Record<Nearness, number> = { brabo: 40, former: 30, division: 20, nemesis: 15, top: 10, rest: 0 };

export function rank(stories: Story[], ctx: NearnessContext, recent: Headline[]): Story[] {
  return stories.map((s) => {
    const subjects = subjectsOf(s);
    const since = addDays(s.date, -3);
    const repeated = recent.some((h) => h.date >= since && h.date < s.date && h.subjects.some((id) => subjects.includes(id)));
    return { s, score: s.weight + BONUS[nearnessOf(s, ctx)] - (repeated ? 25 : 0) };
  }).sort((a, b) => b.score - a.score || b.s.weight - a.s.weight || a.s.id.localeCompare(b.s.id)).map(({ s }) => s);
}

export interface LineContext {
  managerOf?: (clubId: string) => string | undefined;
}

type Names = (id: string) => string;
const money = (fee: number) => `€${fee.toLocaleString('en-GB')}`;
const scoreOf = (score: [number, number]) => score.join('–');

export function storyFact(f: StoryFacts, name: Names): string {
  switch (f.kind) {
    case 'result': return `${name(f.home)} ${scoreOf(f.score)} ${name(f.away)}.`;
    case 'goals': return `${name(f.personId)} scored ${f.count} for ${name(f.clubId)}.`;
    case 'transfer':
    case 'deadline': return `${name(f.personId)} joined ${name(f.to)}${f.from ? ` from ${name(f.from)}` : ''}${f.deadline ? ' on deadline day' : ''}.`;
    case 'sacking': return `${name(f.clubId)} sacked ${name(f.managerId)}.`;
    case 'hiring': return `${name(f.clubId)} appointed ${name(f.managerId)} as manager.`;
    case 'retirement': return `${name(f.personId)} retired at ${f.age}, with ${f.goals} goals in ${f.apps} appearances.`;
    case 'debut': return `${name(f.personId)} made a debut for ${name(f.clubId)} at ${f.age}.`;
    case 'loan-in': return `${name(f.personId)} joined Brabo on loan from ${name(f.from)} for ${f.days} days.`;
    case 'breakthrough': return `${name(f.mentorId)} helped ${name(f.habitId)} gain ${f.gain === '+1' ? 'a point of form' : 'a trait'}.`;
    case 'loan-out': return `${name(f.habitId)} finished a loan at ${name(f.clubId)} with ${f.goals} goals in ${f.apps} appearances.`;
    case 'signed': return `Brabo signed ${name(f.personId)} for ${money(f.fee)}.`;
    case 're-tied': return f.habitId ? `Brabo tied ${name(f.personId)} to ${name(f.habitId)}.` : `Brabo removed ${name(f.personId)}’s habit link.`;
    case 'facing': return `${name(f.personId)} lined up for ${name(f.clubId)} against Brabo.`;
    case 'award': return `${name(f.id)} ${f.place === 1 ? 'won' : f.place === 2 ? 'came second for' : 'came third for'} the ${f.period === 'month' ? 'monthly ' : ''}${AWARD_NAME[f.award]} award.`;
    case 'milestone': return `${name(f.personId)} ${MILESTONE[f.what]}.`;
    case 'giant': return f.score[0] === f.score[1]
      ? `${name(f.winner)} beat ${name(f.loser)} on penalties after a ${scoreOf(f.score)} draw in the cup.`
      : `${name(f.winner)} beat ${name(f.loser)} ${scoreOf(f.score)} in the cup.`;
    case 'nemesis': return `${name(f.who)} has been a thorn in Brabo’s side.`;
    case 'watching': return `A big club is watching ${name(f.habitId)}.`;
    case 'mentor': return `${name(f.habitId)} ${f.done ? 'completed' : 'missed'} day ${f.day} of work with ${name(f.mentorId)}.`;
    // Part 4's own kinds: the chat tells these; the front page only needs a plain fact.
    case 'storyline': return storylineFact(f, name(f.habitId));
    case 'captain': return `${name(f.habitId)} is Brabo's new captain.`;
    case 'legend': return `${name(f.subject)} became a Brabo legend.`;
    case 'era': return `${f.name} (${f.from} to ${f.to}).`;
    case 'old-self': return `${f.month} was founded as an Old Self.`;
    case 'master': return f.text;
  }
}

// A plain sentence for each storyline beat; kind about slumps and broken streaks (part 4's tone rule).
function storylineFact(f: Extract<StoryFacts, { kind: 'storyline' }>, who: string): string {
  const days = f.n ? `${f.n} days` : 'days';
  switch (f.line) {
    case 'streak':
      if (f.beat === 'ended') return `${who}'s run ended${f.n ? ` at ${f.n} days` : ''}. A rest, then go again.`;
      return `${who} has trained ${days} in a row.`;
    case 'slump':
      return f.beat === 'back' ? `${who} is back to his old level.` : `${who} has dipped a little. There's a way back.`;
    case 'best': return `${who} set a personal best.`;
    case 'pushing':
      if (f.beat === 'took') return `${who} has won a place in the side.`;
      return `${who} is closing in on a place in the side.`;
    case 'arrival':
      return f.beat === 'settled' ? `${who} has settled in at Brabo.` : `${who} has arrived at Brabo.`;
  }
}

const AWARD_NAME = { player: 'player of the season', boot: 'Golden Boot', young: 'young player', manager: 'manager of the season' };
const MILESTONE = { hundred: 'reached 100 career goals', 'hat-trick': 'scored a hat-trick', 'big-move': 'made a big move', 'tenth-season': 'began a tenth season at one club' };

const NAME_FIELDS = new Set(['id', 'winner', 'loser', 'who', 'home', 'away', 'personId', 'clubId', 'managerId', 'currentManagerId', 'to', 'from', 'mentorId', 'habitId', 'menteeHabit']);

export function lineFor(s: Story, used: { id: string; date: DayKey }[], names: Names, ctx: LineContext = {}): { text: string; lineId?: string } {
  const f = s.facts;
  if (f.kind === 'master') return { text: f.headline };
  const since = addDays(s.date, -30);
  const recent = new Set(used.filter((u) => u.date > since && u.date <= s.date).map((u) => u.id));
  const currentManagerId = f.kind === 'hiring' ? ctx.managerOf?.(f.clubId) : undefined;
  const values: Record<string, unknown> = { ...f, currentManagerId };
  if (f.kind === 'result') {
    values.score = scoreOf(f.score);
    values.margin = Math.abs(f.score[0] - f.score[1]);
  }
  const pool = WORLD_PRESS.filter((line) => line.kind === f.kind && !recent.has(line.id)
    && line.needs.every((key) => values[key] != null && values[key] !== '')
    && (!line.fits || line.fits(f, currentManagerId)));
  if (!pool.length) return { text: storyFact(f, names) };
  const line = pool[hashSeed(s.id) % pool.length];
  const text = line.text.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = values[key];
    if (key === 'fee' && typeof value === 'number') return money(value);
    return NAME_FIELDS.has(key) ? names(String(value)) : String(value);
  });
  return { text, lineId: line.id };
}
