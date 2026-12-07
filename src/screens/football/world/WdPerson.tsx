import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { dayOfLogging, type DayKey } from '../../../domain/dates';
import { clubById, rememberClubs, tierName } from '../../../football/data/load';
import { WORLD_CLUBS, worldClub } from '../../../football/data/world';
import { formTiles, countryName, recordSince, stintsOf, timelineOf } from '../../../football/look/people';
import { quoteFor, situationOf } from '../../../football/look/quotes';
import { shirtNumbers } from '../../../football/look/numbers';
import { fillFor, fillsFor } from '../../../football/master/fills';
import { hiddenPlayerGoals, tablesFor } from '../../../football/store/league';
import { OWN } from '../../../football/store/season';
import { waitingOf } from '../../../football/store/waiting';
import { braboMatchVisibility } from '../../../football/world/spoilers';
import { worldStoryVisibility, readStorySubjects } from '../../../football/world/desk';
import { visibleStories } from '../../../football/world/stories';
import { ageAt } from '../../../football/world/time';
import { WorldPeople } from '../../../football/world/people';
import { awardRows } from '../../../football/world/awards';
import type { Person } from '../../../football/world/types';
import type { StoredMatch } from '../../../football/store/tables';
import type { FbSave, FbSeason, FbSquadRow } from '../../../football/store/tables';
import type { Tier } from '../../../football/types';
import { Arrive } from '../b12/Parts';
import { Hero } from '../b12/people/Hero';
import { ClubBars, FormStrip, HabitLink, ManagerStats, QuoteCard, SeasonRecord, StatTiles, Timeline, Where } from '../b12/people/Sections';
import type { ManagerView, PastBar, PersonData } from '../b12/people/types';

export type { PersonData };

/** The title of a person's page: "Manager" for a manager or a sacked one, "Player" for everyone else. */
export const personTitle = (p: Pick<Person, 'kind' | 'sackedSeason'> | null | undefined): 'Manager' | 'Player' =>
  p && (p.kind === 'manager' || p.sackedSeason !== undefined) ? 'Manager' : 'Player';

const isOwn = (id: string | null | undefined) => id === OWN || id === 'brabo';
const clubName = (id: string): string => {
  if (isOwn(id)) return 'Brabo United';
  try { return clubById(id).name; } catch { return id; }
};
/** A whole number in a range, from a storymaster's words; anything else is nothing. */
const wholeIn = (text: string | undefined, lo: number, hi: number): number | undefined => {
  if (text === undefined || !/^\s*\d{1,3}\s*$/.test(text)) return undefined;
  const n = Number(text);
  return n >= lo && n <= hi ? n : undefined;
};

/**
 * Whether a Brabo match the owner has not watched has added to this person's appearances. It does: a match against
 * his club (or one he played in for Brabo) adds an appearance and any goals when it is played, but not a mark. So
 * "played" and "average" are held back while one is unwatched. Form is never touched by a Brabo match, and goals are
 * corrected below through `hiddenPlayerGoals`.
 */
function appsAreHeldBack(p: Person, matches: StoredMatch[], watched: (id: string) => boolean, season: number): boolean {
  const unseen = matches.filter((m) => m.season === season && !watched(m.id));
  if (isOwn(p.clubId)) return unseen.some((m) => !m.xi || m.xi.some((x) => x.player === `real:${p.id}` || x.player === `youth:real:${p.id}` || (!!p.habitId && x.player === p.habitId)));
  return !!p.clubId && unseen.some((m) => m.opp === p.clubId);
}

/** His marks and appearances this season on the scale of the awards: a Brabo player's watched marks are added in. */
function marksAndApps(p: Person, season: FbSeason, matches: StoredMatch[], save: FbSave, squad: FbSquadRow[]) {
  if (!isOwn(p.clubId)) return { marks: p.season.marks ?? 0, apps: p.season.apps };
  const row = awardRows({ people: new WorldPeople([p]), season, matches, past: [], squad, save })
    .find((r) => r.id === (p.habitId ?? p.id));
  return row ? { marks: row.marks, apps: row.games } : { marks: p.season.marks ?? 0, apps: p.season.apps };
}

async function managerView(
  p: Person, save: FbSave | undefined, season: FbSeason | undefined, matches: StoredMatch[], today: DayKey,
  seed: { on: string; date: string } | undefined, clubs: Map<string, string>, seasons: FbSeason[],
): Promise<ManagerView> {
  const clubId = p.clubId && !isOwn(p.clubId) ? p.clubId : undefined;
  const tier = clubId ? season?.tierOf[clubId] ?? worldClub(clubId)?.division ?? undefined : undefined;
  const full = tier !== undefined && tier <= 5;
  const view: ManagerView = { full, timeline: [] };
  const watched = braboMatchVisibility(matches, save);
  if (clubId) {
    view.club = { id: clubId, name: clubs.get(clubId) ?? clubName(clubId) };
    const stint = p.clubs.at(-1);
    const current = stint && stint.clubId === clubId && stint.to === undefined ? stint : undefined;
    if (season && save && current) {
      const seeded = !!seed && p.clubs.length > 0 && p.clubs[0] === current && current.from <= seed.on;
      const since = seeded ? seed!.date : current.from;
      const world = await db.fbWorldMatches.filter((m) => m.home === clubId || m.away === clubId).toArray();
      const own = matches.filter((m) => m.opp === clubId).map((m) => ({ id: m.id, date: m.date, comp: m.comp, opp: m.opp, result: m.result }));
      const record = recordSince({ clubId, since, world, own, seen: watched });
      // The world keeps this season and the one before; a stint that began earlier is counted from where the results start.
      const keptFrom = seasons.find((s) => s.id === save.season - 1)?.start;
      const pruned = seasons.some((s) => s.id < save.season - 1) && !!keptFrom && since < keptFrom;
      view.record = { ...record, since: pruned ? keptFrom : since, kept: pruned };
      if (tier !== undefined) {
        const rows = tablesFor(season, matches.filter((m) => m.season === season.id), save)[tier as Tier] ?? [];
        const at = rows.findIndex((r) => r.id === clubId);
        if (at >= 0) view.place = { n: at + 1, of: rows.length, division: tierName(tier as Tier) ?? `Division ${tier}` };
      }
    }
    if (full && save) {
      const mine = new Set(p.clubs.map((c) => c.clubId));
      const stories = await db.fbStories.filter((s) => s.subjects.people.includes(p.id) || s.subjects.clubs.some((c) => mine.has(c))).toArray();
      const visible = visibleStories(stories, await worldStoryVisibility(stories, save));
      const { people, habits } = await readStorySubjects(visible);
      const name = (id: string) => people.get(id)?.name ?? habits.get(id)?.name ?? clubs.get(id) ?? clubName(id);
      for (const s of visible) for (const c of s.subjects.clubs) if (!clubs.has(c) && !isOwn(c)) clubs.set(c, clubName(c));
      view.timeline = timelineOf(visible, p, name);
    }
  }
  if (full && save) {
    const said = fillFor(save, 'quote', p.name);
    if (said?.value.trim()) view.quote = { text: said.value.trim(), fromFill: true };
    else if (clubId) {
      // Watched meetings only. A meeting the owner has not watched says nothing: not even "never met".
      const met = matches.filter((m) => m.opp === clubId);
      const meetings = met.filter((m) => watched(m.id)).map((m) => ({ date: m.date, result: m.result }));
      const soon = waitingOf(save).some((w) => w.prep.home === clubId || w.prep.away === clubId);
      view.quote = { text: quoteFor(p.name, situationOf(meetings.length === 0 && met.length > 0 ? undefined : meetings, soon), today), fromFill: false };
    } else view.quote = { text: quoteFor(p.name, situationOf(undefined, false), today), fromFill: false };
  }
  return view;
}

export async function loadWorldPerson(id: string): Promise<PersonData | null> {
  return db.transaction('r', [db.fbPeople, db.fbSeasons, db.fbClubs, db.fbSave, db.fbMatches, db.fbWorldMatches, db.fbStories, db.fbPlayers, db.fbSquad], async () => {
    const person = await db.fbPeople.get(id);
    if (!person) return null;
    const save = await db.fbSave.get('save');
    const seasons = await db.fbSeasons.orderBy('id').reverse().toArray();
    const matches = await db.fbMatches.toArray();
    const hidden = hiddenPlayerGoals(matches, save);
    rememberClubs(await db.fbClubs.toArray());
    const today = dayOfLogging(Date.now());
    const clubs = new Map(person.clubs.map(({ clubId }) => [clubId, clubName(clubId)]));
    if (person.clubId) clubs.set(person.clubId, clubName(person.clubId));
    const history = seasons.flatMap((s, i) => {
      const snapshot = s.playerSummary?.[id];
      const end = seasons[i - 1]?.start;
      const playedHere = person.clubs.some((c) => (!end || c.from < end) && (!c.to || c.to > s.start));
      if (!snapshot && !playedHere && s.id !== person.retired && s.id !== save?.season) return [];
      if (person.retired !== null && s.id > person.retired) return [];
      const current = s.id === save?.season;
      const unseen = hidden.get(s.id)?.get(id) ?? 0;
      const goals = current ? person.season.goals : snapshot?.goals ?? s.summary?.topScorers.find((p) => p.personId === id)?.goals;
      return [{ id: s.id, goals: goals === undefined ? undefined : Math.max(0, goals - unseen), rating: current ? person.rating : snapshot?.rating }];
    });

    const season = seasons.find((s) => s.id === save?.season) ?? seasons[0];
    const activation = save?.switch3a;
    const seed = activation ? { on: activation.on, date: activation.seedDate ?? activation.on } : undefined;
    const age = ageAt(person, (season?.id ?? 0) - (activation?.season ?? season?.id ?? 0), activation?.seedDate ?? activation?.on ?? season?.start ?? today);
    const isManager = personTitle(person) === 'Manager';
    const data: PersonData = {
      person, clubs, seasons: history, today, age, country: countryName(person.nation), isManager,
      club: person.clubId ? { id: person.clubId, name: clubs.get(person.clubId)! } : undefined,
      tiles: [], form: formTiles(person.form), stints: [], past: [],
      habitId: person.habitId,
    };
    data.stints = stintsOf(person.clubs, seed, today).map((s) => ({ ...s, name: clubs.get(s.clubId) ?? clubName(s.clubId) }));
    if (save) {
      // Earlier clubs the storymaster named, newest first; a club we know by name gets its colours.
      data.past = fillsFor(save, 'past', person.name).map((f): PastBar => ({ id: WORLD_CLUBS.find((c) => c.name === f.value)?.id, name: f.value, years: f.detail })).reverse();
    }

    if (isManager) {
      data.manager = await managerView(person, save, season, matches, today, seed, clubs, seasons);
      return data;
    }

    // A player: four equal tiles.
    const unseenGoals = (s: number) => hidden.get(s)?.get(id) ?? 0;
    const goals = Math.max(0, person.season.goals - unseenGoals(save?.season ?? 0));
    const allHidden = [...hidden.values()].reduce((sum, bySeason) => sum + (bySeason.get(id) ?? 0), 0);
    const career = Math.max(0, person.total.goals - allHidden);
    const watched = braboMatchVisibility(matches, save);
    const held = !!save && !!season && appsAreHeldBack(person, matches, watched, save.season);
    const { marks, apps } = save && season ? marksAndApps(person, season, matches, save, await db.fbSquad.toArray()) : { marks: person.season.marks ?? 0, apps: person.season.apps };
    const assists = save ? wholeIn(fillFor(save, 'assists', person.name)?.value, 0, 99) : undefined;
    data.tiles = [
      { value: String(goals), label: goals === 1 ? 'goal' : 'goals' },
      { value: held ? '–' : String(apps), label: 'played' },
      { value: held || !apps ? '–' : (marks / apps).toFixed(1), label: 'average mark' },
      assists !== undefined ? { value: String(assists), label: assists === 1 ? 'assist' : 'assists' } : { value: String(career), label: 'career goals' },
    ];
    if (held) data.wait = 'Played and average come back once you have watched your latest Brabo match.';
    // His shirt number: the storymaster's, or the fixed one from his position and id.
    const filled = save ? wholeIn(fillFor(save, 'number', person.name)?.value, 1, 99) : undefined;
    if (filled !== undefined) data.number = filled;
    else if (person.clubId && person.retired === null) {
      const squad = await db.fbPeople.where('clubId').equals(person.clubId).toArray();
      data.number = shirtNumbers(squad.filter((p) => (p.kind === 'player' || p.kind === 'youth') && p.retired === null)).get(person.id);
    }
    return data;
  });
}

export function WdPersonView({ data }: { data: PersonData }) {
  const { person, manager } = data;
  const worldPeople = manager;
  return <article className="b12-pp">
    <Arrive>
      <Hero data={data} />
      {worldPeople ? <ManagerStats data={data} /> : <StatTiles data={data} />}
      {!worldPeople && <FormStrip data={data} />}
      {worldPeople?.full && worldPeople.timeline.length > 0 && <Timeline items={worldPeople.timeline} />}
      {worldPeople?.full && worldPeople.quote && <QuoteCard manager={person.name} club={worldPeople.club?.id ?? ''} text={worldPeople.quote.text} />}
      {!worldPeople && person.position && <Where data={data} />}
      <ClubBars data={data} />
      {!worldPeople && <SeasonRecord data={data} />}
      {data.habitId && <HabitLink id={data.habitId} />}
    </Arrive>
  </article>;
}

export function WdPerson({ id }: { id: string }) {
  const data = useLiveQuery(() => loadWorldPerson(id), [id]);
  if (data === undefined) return null;
  return data ? <WdPersonView data={data} /> : <p className="fb-s">Person not found.</p>;
}
