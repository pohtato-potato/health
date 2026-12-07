import { db } from '../../db/db';
import { addDays, dayOfLogging, daysBetween, type DayKey } from '../../domain/dates';
import { seasonLength } from '../calendar';
import { loanById } from '../content/loans';
import { clubById, rememberClubs } from '../data/load';
import { peopleSnapshot } from '../data/people';
import { shapeOf, worldOf } from '../pyramid/shape';
import type { World } from '../store/play';
import { OWN } from '../store/season';
import { on3a } from '../store/switch3a';
import type { FbSave, FbSeason, WorldDesk, WorldIssue } from '../store/tables';
import { fixtureFor } from '../store/tonight';
import { peopleAt } from './people';
import { braboMatchVisibility } from './spoilers';
import { visibleStories } from './stories';
import { lineFor, nearnessOf, rank, storyFact, subjectsOf, type NearnessContext } from './storyteller';
import type { Person, Story, StoryFacts, StoryKind } from './types';

/** Stories kept for the front page: 5 are shown, the rest wait in case the first ones spoil an unwatched match. */
export const FRONT_SHOWN = 5;
const FRONT_KEPT = 8;

export const ROUNDUP_GROUPS = [
  { id: 'results', label: 'Results that mattered' },
  { id: 'moves', label: 'Moves' },
  { id: 'managers', label: 'Managers' },
  { id: 'youth', label: 'Rising youth' },
  { id: 'former', label: 'Your former players' },
] as const;

type Group = (typeof ROUNDUP_GROUPS)[number]['id'];

function isFormer(person: Person | undefined): boolean {
  return Boolean(person && (person.former || (person.habitId && person.clubId && person.clubId !== OWN && person.clubId !== 'brabo')));
}

export function roundupGroup(s: Story, former: (id: string) => boolean = () => false): Group {
  if (s.kind === 'loan-out' || s.kind === 'facing' || s.kind === 'watching' || s.subjects.people.some(former)) return 'former';
  switch (s.kind) {
    case 'transfer': case 'deadline': case 'loan-in': case 'signed': return 'moves';
    case 'hiring': case 'sacking': return 'managers';
    case 'debut': case 'mentor': case 'breakthrough': case 're-tied': return 'youth';
    default: return 'results';
  }
}

function namesFor(people: ReadonlyMap<string, Person>, habits: ReadonlyMap<string, { name: string }>) {
  return (id: string) => {
    const name = people.get(id)?.name ?? habits.get(id)?.name ?? loanById(id)?.name;
    if (name) return name;
    if (id === 'brabo') return 'Brabo United';
    try { return clubById(id).name; } catch { return id; }
  };
}

/**
 * The day's stories. The fold runs while Brabo's match is still unwatched, so the stories that spoil it stay in: the
 * issue holds them in reserve, and every reader drops them until the match is watched (`loadWorldDesk`).
 */
function candidates(w: World, from: DayKey, until: DayKey): Story[] {
  const rows = new Map<string, Story>();
  for (const s of [...(w.worldDeskHistory?.stories ?? []), ...w.stories]) {
    if (s.date >= from && s.date <= until) rows.set(s.id, s);
  }
  return [...rows.values()];
}

function nearnessContext(save: FbSave, season: FbSeason | undefined, people: Iterable<Person>, habitPeople: Set<string>): NearnessContext {
  let nextOpp: string | undefined;
  if (season && save.phase === 'season') {
    for (let day = save.day; day <= seasonLength(worldOf(season)) && !nextOpp; day++) {
      nextOpp = fixtureFor({ ...save, day }, season)?.opp || undefined;
    }
  }
  return {
    braboTier: season?.tierOf[OWN] ?? 0, nextOpp, nemesis: save.nemesis?.id, rivals: save.rivals.map((r) => r.clubId), tierOf: season?.tierOf ?? {},
    habitPeople, formerPeople: new Set([...people].filter(isFormer).map((p) => p.id)),
  };
}

function ranked(w: World, rows: Story[], desk: WorldDesk): Story[] {
  const people = [...new Set(rows.flatMap((s) => s.subjects.people))].flatMap((id) => {
    const person = w.people.get(id);
    return person ? [person] : [];
  });
  const ctx = nearnessContext(w.save, w.season, people, new Set([...w.roster.keys(), ...w.squad.map((p) => p.id)]));
  return rank(rows, ctx, desk.headlines ?? []);
}

function deskFor(w: World): WorldDesk {
  return w.save.worldDesk ?? { front: { date: '', ids: [] }, roundups: [], used: [] };
}

function publish(w: World, desk: WorldDesk, date: DayKey, stories: Story[]): WorldIssue {
  const names = namesFor(w.people, new Map<string, { name: string }>([...w.roster, ...w.squad.map((p) => [p.id, p] as const)]));
  const lines: Record<string, string> = {};
  for (const s of stories) {
    // Use the publication date for the cooldown, including a story reprinted in a later round-up.
    const line = lineFor({ ...s, date }, desk.used, names, { managerOf: (clubId) => [...peopleAt(w.people, clubId)].find((p) => p.kind === 'manager')?.id });
    lines[s.id] = line.text;
    if (line.lineId) desk.used.push({ id: line.lineId, date });
  }
  return { date, ids: stories.map((s) => s.id), lines };
}

export function buildFront(w: World, date: DayKey): void {
  if (!on3a(w.save, date)) return;
  const prior = deskFor(w);
  if (prior.front.date >= date) return;
  const since = addDays(date, -3);
  const headlines = (prior.headlines ?? []).filter((h) => h.date >= since);
  const desk = { ...prior, used: [...prior.used], headlines };
  const today = candidates(w, date, date);
  const rows = ranked(w, today, desk);
  // The storymaster's lead for the day goes ahead of the ranking.
  const lead = today.find((s) => s.facts.kind === 'master' && s.facts.lead);
  const headline = lead ?? rows.find((s) => !headlines.some((h) => h.date > since && h.kind === s.kind));
  const stories = headline ? [headline, ...rows.filter((s) => s.id !== headline.id).slice(0, FRONT_KEPT - 1)] : rows.slice(0, FRONT_KEPT);
  desk.front = { ...publish(w, desk, date, stories), ...(headline ? {} : { headline: false }) };
  if (headline) headlines.push({ id: headline.id, date, kind: headline.kind, subjects: subjectsOf(headline) });
  w.save.worldDesk = desk;
}

export function buildRoundup(w: World, date: DayKey): void {
  const on = w.save.switch3a?.on;
  if (!on || date < on) return;
  const prior = deskFor(w);
  const oldest = w.oldSeasons.find((s) => s.id === w.season.id - 1)?.start ?? w.worldDeskHistory?.previousStart;
  const keep = (d: DayKey) => !oldest || d >= oldest;
  const cooldown = addDays(date, -30);
  const desk = { ...prior, roundups: prior.roundups.filter((r) => keep(r.date)), used: prior.used.filter((line) => line.date > cooldown) };
  if ((daysBetween(on, date) + 1) % 3 === 0 && !desk.roundups.some((r) => r.date === date)) {
    const stories = ranked(w, candidates(w, addDays(date, -2), date), desk);
    const groups = ROUNDUP_GROUPS.map(({ id }) => stories.filter((s) => roundupGroup(s, (person) => isFormer(w.people.get(person))) === id));
    const selected = new Set(groups.flatMap((g) => g.slice(0, 1)));
    for (const s of stories) {
      if (selected.size === 20) break;
      selected.add(s);
    }
    desk.roundups.push(publish(w, desk, date, groups.flatMap((g) => g.filter((s) => selected.has(s)))));
  }
  if (w.save.worldDesk || desk.roundups.length) w.save.worldDesk = desk;
}

/** A name in a printed line that has a page of its own (what `linkText` takes). */
export interface PrintedWho { kind: 'club' | 'person' | 'habit'; id: string; name: string }

export interface PrintedItem {
  id: string;
  text: string;
  group: Group;
  /** What the story is about, for the pages that draw more than its line. Left off by older callers. */
  kind?: StoryKind;
  date?: DayKey;
  facts?: StoryFacts;
  /** The story's own clubs, people and habit players, with their names. */
  who?: PrintedWho[];
}

export interface PrintedIssue {
  date: DayKey;
  items: PrintedItem[];
  headline?: boolean;
}

export interface WorldParcelNews { headline?: string; related?: string }

/** The names a story's own line may link: its clubs, people and habit players, by the name the line uses. */
function whoOf(s: Story, names: (id: string) => string): PrintedWho[] {
  const out: PrintedWho[] = [];
  for (const [kind, ids] of [['club', s.subjects.clubs], ['person', s.subjects.people], ['habit', s.subjects.habits]] as const) {
    for (const id of ids) {
      const name = names(id);
      if (name && name !== id) out.push({ kind, id, name });
    }
  }
  return out;
}

export async function worldStoryVisibility(rows: Story[], save: FbSave) {
  const matches = await db.fbMatches.bulkGet([...new Set(rows.flatMap((s) => s.spoils ? [s.spoils] : []))]);
  const known = matches.filter((m) => m !== undefined);
  const watched = braboMatchVisibility(known, save);
  const knownIds = new Set(known.map((m) => m.id));
  return (id: string) => knownIds.has(id) && watched(id);
}

export async function readStorySubjects(rows: Story[]) {
  const peopleIds = [...new Set(rows.flatMap((s) => s.subjects.people))];
  const habitIds = [...new Set([...peopleIds, ...rows.flatMap((s) => s.subjects.habits)])];
  const people = new Map<string, Person>();
  const habits = new Map<string, { name: string }>();
  for (const p of await db.fbPeople.bulkGet(peopleIds)) if (p) people.set(p.id, p);
  for (const p of await db.fbPlayers.bulkGet(habitIds)) if (p) habits.set(p.id, p);
  for (const p of await db.fbSquad.bulkGet(habitIds)) if (p) habits.set(p.id, p);
  return { people, habits };
}

export async function readWorldNearness(save: FbSave, { people, habits }: Awaited<ReturnType<typeof readStorySubjects>>) {
  return nearnessContext(save, await db.fbSeasons.get(save.season), people.values(), new Set(habits.keys()));
}

export async function loadWorldDesk(today = dayOfLogging(Date.now()), forParcel = false) {
  return db.transaction('r', [db.fbSave, db.fbStories, db.fbMatches, db.fbPeople, db.fbPlayers, db.fbSquad, db.fbClubs, db.fbSeasons], async () => {
    const save = await db.fbSave.get('save');
    const desk = save?.worldDesk;
    const taken = save && on3a(save, today) ? save.switch3a?.seedDate ?? peopleSnapshot.taken : undefined;
    if (!save || !desk || !taken) return { front: null, roundups: [], taken, parcel: undefined };

    const front = desk.front.date >= addDays(today, -1) && desk.front.date <= today ? desk.front : null;
    const roundups = forParcel ? [] : desk.roundups.filter((r) => r.date <= today);
    const issues = front ? [front, ...roundups] : roundups;
    const ids = [...new Set(issues.flatMap((issue) => issue.ids))];
    const rows = forParcel && front
      ? await db.fbStories.where('date').equals(front.date).toArray()
      : (await db.fbStories.bulkGet(ids)).filter((s): s is Story => s !== undefined);
    const visible = visibleStories(rows, await worldStoryVisibility(rows, save));
    const byId = new Map(visible.map((s) => [s.id, s]));
    const subjects = await readStorySubjects(visible);
    rememberClubs(await db.fbClubs.toArray());
    const names = namesFor(subjects.people, subjects.habits);
    const print = (issue: WorldIssue): PrintedIssue => ({
      date: issue.date,
      headline: issue.headline !== false && issue.ids.some((id) => byId.has(id)),
      items: issue.ids.flatMap((id) => {
        const s = byId.get(id);
        return s ? [{
          id, text: issue.lines?.[id] ?? lineFor(s, desk.used, names).text, group: roundupGroup(s, (person) => isFormer(subjects.people.get(person))),
          kind: s.kind, date: s.date, facts: s.facts, who: whoOf(s, names),
        }] : [];
      }).slice(0, issue === front ? FRONT_SHOWN : undefined),
    });
    const printed = front && print(front);
    let parcel: WorldParcelNews | undefined;
    if (forParcel && printed && visible.length > 0) {
      const ctx = await readWorldNearness(save, subjects);
      const headline = printed.headline ? printed.items[0] : undefined;
      const closest = rank(visible, ctx, desk.headlines ?? []).find((s) => {
        const near = nearnessOf(s, ctx);
        return near === 'brabo' || near === 'former';
      });
      const related = closest && closest.id !== headline?.id
        ? printed.items.find((item) => item.id === closest.id)?.text ?? storyFact(closest.facts, names) : undefined;
      if (headline || related) parcel = { headline: headline?.text, related };
    }
    return { front: printed, roundups: roundups.map(print).reverse(), taken, parcel };
  });
}

export interface WorldDivision {
  tier: number;
  name: string;
  clubs: { id: string; name: string }[];
}

export async function loadWorldDivisions(): Promise<WorldDivision[]> {
  return db.transaction('r', [db.fbSave, db.fbSeasons, db.fbClubs], async () => {
    const save = await db.fbSave.get('save');
    const season = save && await db.fbSeasons.get(save.season);
    if (!season) return [];
    rememberClubs(await db.fbClubs.toArray());
    const shape = shapeOf(season);
    return shape.divisions.map((tier) => ({
      tier, name: shape.name(tier),
      clubs: Object.keys(season.tierOf).filter((id) => season.tierOf[id] === tier)
        .map((id) => ({ id, name: clubById(id).name })).sort((a, b) => a.name.localeCompare(b.name)),
    }));
  });
}
