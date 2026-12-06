import { daysBetween, type DayKey } from '../../domain/dates';
import { hashSeed, pick, rng } from '../rng';
import type { World } from '../store/play';
import { OWN } from '../store/season';
import type { StoredMatch } from '../store/tables';
import { markOf } from './match';
import { braboMatchVisibility } from './spoilers';
import { pushStory, story } from './stories';
import type { Person, Story, WorldMatch } from './types';

const isWorldSide = (id: string) => id !== OWN && id !== 'brabo';

// ---------------------------------------------------------------- milestones

export interface MilestoneNight {
  date: DayKey;
  /** Tonight's world matches. */
  matches: WorldMatch[];
  people: ReadonlyMap<string, Person>;
  tierOf: Record<string, number>;
  /** The first day of every season so far, the current one last. */
  seasonStarts: DayKey[];
  /** `${personId}:${matchId}` for goal stories already written, so a hat-trick is not told twice. */
  told?: ReadonlySet<string>;
  /** The Brabo match a world match would give away (the club that knocked Brabo out, still in the cup). */
  spoilsOf?: (m: WorldMatch) => string | undefined;
}

const BIG_MOVE_RATING = 85;
const TENTH = 10;

/** 100 career goals, a hat-trick, a big move (rating 85+, to a higher division) and a 10th season at one club. */
export function milestones(n: MilestoneNight): Story[] {
  const out: Story[] = [];
  const subjects = (p: Person, clubId: string): Story['subjects'] =>
    ({ clubs: [clubId], people: [p.id], habits: p.habitId ? [p.habitId] : [] });

  for (const m of n.matches) {
    const goals = new Map<string, number>();
    for (const s of m.scorers) if (!s.own) goals.set(s.personId, (goals.get(s.personId) ?? 0) + 1);
    for (const [id, count] of [...goals].sort(([a], [b]) => a.localeCompare(b))) {
      const p = n.people.get(id);
      if (!p?.clubId || n.told?.has(`${id}:${m.id}`)) continue;
      if (p.total.goals >= 100 && p.total.goals - count < 100) {
        out.push(story(n.date, { kind: 'milestone', personId: id, what: 'hundred', clubId: p.clubId }, { weight: 75, subjects: subjects(p, p.clubId), spoils: n.spoilsOf?.(m) }));
      } else if (count >= 3) {
        out.push(story(n.date, { kind: 'milestone', personId: id, what: 'hat-trick', clubId: p.clubId }, { weight: 60, subjects: subjects(p, p.clubId), spoils: n.spoilsOf?.(m) }));
      }
    }
  }

  const current = n.seasonStarts.at(-1);
  for (const p of [...n.people.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    if (p.retired !== null || !p.clubId || (p.kind !== 'player' && p.kind !== 'youth')) continue;
    const stint = p.clubs.at(-1);
    if (!stint || stint.to !== undefined) continue;
    const previous = p.clubs.at(-2);
    if (stint.from === n.date && previous && p.rating >= BIG_MOVE_RATING
      && (n.tierOf[p.clubId] ?? 99) < (n.tierOf[previous.clubId] ?? 0)) {
      out.push(story(n.date, { kind: 'milestone', personId: p.id, what: 'big-move', clubId: p.clubId, from: previous.clubId }, { weight: 65, subjects: subjects(p, p.clubId) }));
    }
    // A stint covers the season it began in, and every season that has started since.
    if (current === n.date && !previous && n.seasonStarts.filter((s) => s > stint.from && s <= n.date).length + 1 === TENTH) {
      out.push(story(n.date, { kind: 'milestone', personId: p.id, what: 'tenth-season', clubId: p.clubId }, { weight: 55, subjects: subjects(p, p.clubId) }));
    }
  }
  return out;
}

// -------------------------------------------------------------- giant-killers

export interface CupTie {
  matchId: string;
  home: string;
  away: string;
  score: [number, number];
  pens?: [number, number];
  /** Brabo's own tie: the story waits until that match is watched. */
  spoils?: string;
}

export const GIANT_GAP = 3;

/** A cup win by a club 3 or more divisions lower. Weight 50 + 10 × the gap. */
export function giantKillers(ties: CupTie[], tierOf: Record<string, number>, date: DayKey): Story[] {
  const out: Story[] = [];
  for (const t of ties) {
    const [h, a] = t.score;
    const homeWon = h !== a ? h > a : t.pens ? t.pens[0] > t.pens[1] : undefined;
    if (homeWon === undefined) continue;
    const winner = homeWon ? t.home : t.away, loser = homeWon ? t.away : t.home;
    const gap = (tierOf[winner] ?? 0) - (tierOf[loser] ?? 0);
    if (gap < GIANT_GAP || !tierOf[loser]) continue;
    // The winner's goals come first, so the line never reads the score backwards.
    const score: [number, number] = homeWon ? [h, a] : [a, h];
    out.push(story(date, { kind: 'giant', matchId: t.matchId, winner, loser, gap, score }, {
      weight: Math.min(100, 50 + 10 * gap), subjects: { clubs: [winner, loser], people: [], habits: [] }, spoils: t.spoils ?? null,
    }));
  }
  return out;
}

// -------------------------------------------------------------------- nemesis

export interface NemesisMatch {
  season: number;
  comp: string;
  opp: string;
  result: 'W' | 'D' | 'L';
  /** The people who scored against Brabo. */
  scorers: string[];
  managerId?: string;
}
export interface Nemesis { id: string; kind: 'person' | 'club' | 'manager' }

const CUP_COMPS: ReadonlySet<string> = new Set(['bigcup', 'tiercup']);
export const NEMESIS_LEAD = 2;

/**
 * Over the last 2 seasons: goals against Brabo (a person), wins against Brabo (a club, a manager), and cup exits
 * (counted twice). The leader must be at least 2 points clear of the next, or there is no nemesis.
 */
export function nemesisOf(history: NemesisMatch[], now: { season: number }): Nemesis | undefined {
  const score = new Map<string, { kind: Nemesis['kind']; id: string; points: number }>();
  const add = (kind: Nemesis['kind'], id: string, points: number) => {
    const key = `${kind}:${id}`;
    const row = score.get(key) ?? { kind, id, points: 0 };
    row.points += points;
    score.set(key, row);
  };
  const clubScore = new Map<string, number>();
  const managerScore = new Map<string, { points: number; clubs: Set<string> }>();
  for (const m of history) {
    if (m.season < now.season - 1 || m.season > now.season) continue;
    for (const id of m.scorers) add('person', id, 1);
    if (m.result !== 'L') continue;
    const points = CUP_COMPS.has(m.comp) ? 2 : 1;
    add('club', m.opp, points);
    clubScore.set(m.opp, (clubScore.get(m.opp) ?? 0) + points);
    if (m.managerId) {
      const row = managerScore.get(m.managerId) ?? { points: 0, clubs: new Set<string>() };
      row.points += points;
      row.clubs.add(m.opp);
      managerScore.set(m.managerId, row);
    }
  }
  // A manager who only ever beat Brabo with one club is that club's result again: he counts only when he has done more.
  for (const [id, { points, clubs }] of managerScore) {
    const best = Math.max(...[...clubs].map((c) => clubScore.get(c) ?? 0));
    if (points > best) add('manager', id, points);
  }
  const ranked = [...score.values()].sort((a, b) => b.points - a.points || a.id.localeCompare(b.id));
  const [lead, next] = ranked;
  if (!lead || lead.points - (next?.points ?? 0) < NEMESIS_LEAD) return undefined;
  return { id: lead.id, kind: lead.kind };
}

/** Brabo's watched matches in the last 2 seasons, as the nemesis counts them. A match not yet watched tells nothing. */
export function nemesisHistory(matches: StoredMatch[], managerAt: (clubId: string, date: DayKey) => string | undefined): NemesisMatch[] {
  return matches.filter((m) => m.watched && m.comp !== 'friendly' && m.opp && isWorldSide(m.opp)).map((m) => ({
    season: m.season, comp: m.comp, opp: m.opp, result: m.result,
    scorers: (m.credits ?? []).flatMap((c) => c.kind === 'opp-goal' ? [c.player] : []),
    managerId: managerAt(m.opp, m.date),
  }));
}

export function managerAt(people: Iterable<Person>): (clubId: string, date: DayKey) => string | undefined {
  const managers = [...people].filter((p) => p.kind === 'manager');
  return (clubId, date) => managers.find((m) => m.clubs.some((c) => c.clubId === clubId && c.from <= date && (c.to === undefined || c.to > date)))?.id;
}

/** Is he in the opposing side tonight? A person plays for them, the club is theirs, or the manager is. */
export function nemesisMeets(n: Nemesis | undefined, opp: string, side: { people: Iterable<Pick<Person, 'id' | 'clubId'>>; manager?: string }): boolean {
  if (!n) return false;
  if (n.kind === 'club') return n.id === opp;
  if (n.kind === 'manager') return side.manager === n.id;
  return [...side.people].some((p) => p.id === n.id && p.clubId === opp);
}

// ------------------------------------------------------------ big club watching

export interface FormRow { id: string; clubId: string; tier: number; form: number[]; habitId?: string }
export const WATCH_DAYS = 21;
export const WATCH_GAP = 14;
const TOP_SHARE = 0.05;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * A habit player in the top 5% of his division's form for 21 days: a top-division club "is watching". A story only,
 * at most one every 14 days, and nothing in the squad changes. `run` counts each habit player's days in the top 5%.
 */
export function bigClubWatching(o: {
  date: DayKey; players: FormRow[]; topClubs: string[]; run: Record<string, number>; watchedOn?: DayKey; seed: number;
}): { stories: Story[]; run: Record<string, number>; watchedOn?: DayKey } {
  const byTier = new Map<number, FormRow[]>();
  for (const p of o.players) if (p.form.length >= 3) byTier.set(p.tier, [...(byTier.get(p.tier) ?? []), p]);
  const hot = new Set<string>();
  for (const rows of byTier.values()) {
    const sorted = [...rows].sort((a, b) => mean(b.form) - mean(a.form) || a.id.localeCompare(b.id));
    for (const p of sorted.slice(0, Math.max(1, Math.ceil(sorted.length * TOP_SHARE)))) if (p.habitId) hot.add(p.habitId);
  }
  const run: Record<string, number> = {};
  for (const id of hot) run[id] = (o.run[id] ?? 0) + 1;
  const due = o.watchedOn === undefined || daysBetween(o.watchedOn, o.date) >= WATCH_GAP;
  const ready = [...hot].sort().filter((id) => run[id] >= WATCH_DAYS);
  if (!due || !ready.length) return { stories: [], run, watchedOn: o.watchedOn };
  const habitId = ready[0];
  const player = o.players.find((p) => p.habitId === habitId)!;
  const clubs = o.topClubs.filter((c) => c !== player.clubId).sort();
  if (!clubs.length) return { stories: [], run, watchedOn: o.watchedOn };
  const clubId = pick(rng(hashSeed(String(o.seed), habitId, o.date)), clubs);
  delete run[habitId];
  return {
    stories: [story(o.date, { kind: 'watching', habitId, clubId }, {
      weight: 55, subjects: { clubs: [clubId, player.clubId], people: player.clubId === OWN ? [] : [player.id], habits: [habitId] },
    })],
    run, watchedOn: o.date,
  };
}

// ---------------------------------------------------------------- the night

type NightWorld = Pick<World, 'people' | 'season' | 'oldSeasons' | 'stories' | 'worldMatches' | 'save' | 'past' | 'matches' | 'clubs'>;

/** After each night when the world is on: milestones, a changed nemesis, and a big club watching. */
export function seasonStories(w: NightWorld, date: DayKey, spoilsOf?: (m: WorldMatch) => string | undefined): void {
  const tierOf = w.season.tierOf;
  const told = new Set(w.stories.flatMap((s) => s.facts.kind === 'goals' ? [`${s.facts.personId}:${s.facts.matchId}`] : []));
  const starts = [...w.oldSeasons.map((s) => s.start), w.season.start].sort();
  const tonight = w.worldMatches.filter((m) => m.id.split(':')[1] === date);
  for (const s of milestones({ date, matches: tonight, people: w.people, tierOf, seasonStarts: starts, told, spoilsOf })) pushStory(w, s);

  const history = nemesisHistory([...w.past, ...w.matches], managerAt(w.people.values()));
  const now = nemesisOf(history, { season: w.season.id });
  const before = w.save.nemesis ?? undefined;
  if (now?.id !== before?.id || now?.kind !== before?.as) {
    w.save.nemesis = now ? { id: now.id, as: now.kind } : null;
    // The story is told once per named nemesis, not again when the lead dips below 2 and returns.
    if (now && w.save.nemesisNamed !== `${now.kind}:${now.id}`) {
      w.save.nemesisNamed = `${now.kind}:${now.id}`;
      pushStory(w, story(date, { kind: 'nemesis', who: now.id, as: now.kind }, {
        weight: 60, subjects: { clubs: [OWN, ...(now.kind === 'club' ? [now.id] : [])], people: now.kind === 'club' ? [] : [now.id], habits: [] },
      }));
    }
  }

  const players: FormRow[] = [...w.people.values()].flatMap((p) => {
    const tier = p.clubId ? tierOf[p.clubId] : undefined;
    return p.retired === null && p.clubId && tier !== undefined && (p.kind === 'player' || p.kind === 'youth')
      ? [{ id: p.id, clubId: p.clubId, tier, form: p.form, habitId: p.habitId }] : [];
  });
  // Brabo's own habit players have no world row: their form is the marks from Brabo's last five matches.
  const inRows = new Set(players.flatMap((p) => p.habitId ? [p.habitId] : []));
  const marks = new Map<string, number[]>();
  const seen = braboMatchVisibility([...w.past, ...w.matches], w.save);
  for (const m of [...w.past, ...w.matches].filter((x) => x.season === w.season.id && x.comp !== 'friendly' && x.xi?.length && seen(x.id))) {
    for (const place of m.xi!) {
      if (/^(?:youth:)?real:/.test(place.player) || inRows.has(place.player)) continue;
      const goals = (m.credits ?? []).filter((c) => c.kind === 'goal' && c.player === place.player).length;
      marks.set(place.player, [...(marks.get(place.player) ?? []), markOf(place.rating, goals, m.score[1], m.result)].slice(-5));
    }
  }
  for (const [habitId, form] of marks) players.push({ id: `habit:${habitId}`, clubId: OWN, tier: tierOf[OWN], form, habitId });
  const topClubs = [...w.clubs.values()].filter((c) => !c.folded && tierOf[c.id] === 1 && isWorldSide(c.id)).map((c) => c.id);
  const watch = bigClubWatching({
    date, players, topClubs, run: w.save.watchRun ?? {}, watchedOn: w.save.watchedOn, seed: hashSeed('big-club', String(w.season.id)),
  });
  w.save.watchRun = watch.run;
  w.save.watchedOn = watch.watchedOn;
  for (const s of watch.stories) pushStory(w, s);
}
