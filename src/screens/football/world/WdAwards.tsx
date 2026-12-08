import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { dayOfLogging, type DayKey } from '../../../domain/dates';
import { clubById, rememberClubs, tierName } from '../../../football/data/load';
import { habitLinkable } from '../../../football/look/linkText';
import { awardCardsFor, daysToNextFirst, fillCards, issueMonth, monthName, raceOf, uniqueByName, type AwardCardModel } from '../../../football/look/awards';
import { fillsFor } from '../../../football/master/fills';
import type { Fill } from '../../../football/master/state';
import { OWN } from '../../../football/store/season';
import { on3a } from '../../../football/store/switch3a';
import type { AwardIssue } from '../../../football/store/tables';
import type { Tier } from '../../../football/types';
import { awardRows } from '../../../football/world/awards';
import { WorldPeople } from '../../../football/world/people';
import { Painting } from '../../../ui/Painting';
import { Arrive } from '../b12/Parts';
import { AwardCard, type AwardPeople } from '../b12/people/AwardCard';
import { Race, type RaceEntry } from '../b12/people/Race';

export async function loadWorldAwards(): Promise<AwardIssue[]> {
  const save = await db.fbSave.get('save');
  return save && on3a(save, dayOfLogging(Date.now())) ? [...(save.worldAwards ?? [])].sort((a, b) => b.date.localeCompare(a.date)) : [];
}

const isOwn = (id: string | null | undefined) => id === OWN || id === 'brabo';
/** The club a former habit player is at now, when it is not Brabo. */
const clubAway = (id: string | null | undefined): string | undefined => (id && !isOwn(id) ? id : undefined);
const clubLabel = (id: string): string => {
  if (isOwn(id)) return 'Brabo United';
  try { return clubById(id).name; } catch { return id; }
};

/** What the page needs besides the issues. All of it is safe to show; nothing unwatched is in it. */
export interface AwardsExtras {
  today: DayKey;
  /** Brabo's division: its player card is open, the others folded. */
  braboTier?: number;
  clubOf: Record<string, string | null>;
  people: { id: string; name: string }[];
  /** The habit players who have a page. */
  habits?: string[];
  fills: Fill[];
  race: RaceEntry[];
}

const EMPTY: AwardsExtras = { today: '', clubOf: {}, people: [], fills: [], race: [] };

export async function loadAwardsPage(): Promise<{ issues: AwardIssue[]; extras: AwardsExtras }> {
  return db.transaction('r', [db.fbSave, db.fbPeople, db.fbPlayers, db.fbSquad, db.fbSeasons, db.fbMatches, db.fbClubs], async () => {
    const issues = await loadWorldAwards();
    const save = await db.fbSave.get('save');
    const today = dayOfLogging(Date.now());
    if (!save) return { issues, extras: { ...EMPTY, today } };
    rememberClubs(await db.fbClubs.toArray());
    const season = await db.fbSeasons.get(save.season);
    const fills = fillsFor(save, 'award');
    const ranked = new Set(issues.flatMap((i) => i.awards.flatMap((a) => a.ranked.filter((r) => !r.habit).map((r) => r.id))));
    const rankedHabits = [...new Set(issues.flatMap((i) => i.awards.flatMap((a) => a.ranked.filter((r) => r.habit).map((r) => r.id))))];
    const names = new Set(fills.map((f) => f.value));
    const clubOf: Record<string, string | null> = {};
    for (const p of await db.fbPeople.bulkGet([...ranked])) if (p) clubOf[p.id] = p.clubId;
    for (const id of rankedHabits) {
      const left = clubAway((await db.fbPeople.get(`habit:${id}`))?.clubId);
      if (left) clubOf[id] = left;
    }
    const people = (await db.fbPeople.filter((p) => names.has(p.name)).toArray()).map((p) => { clubOf[p.id] = p.clubId; return { id: p.id, name: p.name }; });

    // The race: the season's goals the way the Golden Boot counts them (the owner's unwatched matches taken off).
    // The roster keeps an academy place (`youth:` id) out of the rows, as the app's own awards do; its ids are the habit pages that exist.
    const roster = new Map((await db.fbPlayers.toArray()).map((p) => [p.id, p]));
    const habits = [...roster.keys()];
    const known = new Set(habits);
    let race: RaceEntry[] = [];
    if (season && on3a(save, today)) {
      const all = await db.fbPeople.toArray();
      const squad = await db.fbSquad.toArray();
      const rows = awardRows({ people: new WorldPeople(all), season, matches: await db.fbMatches.toArray(), past: [], squad, save, roster });
      const byId = new Map(all.map((p) => [p.id, p]));
      const players = new Map([...roster].map(([id, p]) => [id, p.name]));
      for (const y of squad) players.set(y.id, y.name);
      const named = rows.filter((r) => r.goals > 0).map((r) => {
        const habitName = r.habit ? players.get(r.id) ?? byId.get(`habit:${r.id}`)?.name ?? r.id : undefined;
        const club = r.habit ? clubAway(byId.get(`habit:${r.id}`)?.clubId) ?? OWN : byId.get(r.id)?.clubId ?? '';
        return { id: r.id, name: habitName ?? byId.get(r.id)?.name ?? r.id, goals: r.goals, club, habit: r.habit, linked: !r.habit || habitLinkable(r.id, known) };
      });
      race = raceOf(named);
    }
    return { issues, extras: { today, braboTier: season?.tierOf[OWN], clubOf, people, habits, fills, race } };
  });
}

function Cabinet({ title, children, tall }: { title: string; children?: React.ReactNode; tall?: boolean }) {
  return (
    <figure className={tall ? 'b12-aw-cab b12-aw-tall' : 'b12-aw-cab'}>
      <div className="b12-aw-art"><Painting id="fb-room-trophy" alt="The trophy cabinet" className="b12-aw-img" /></div>
      <figcaption><b>{title}</b>{children}</figcaption>
    </figure>
  );
}

function Cards({ cards, braboTier, people, byName }: { cards: AwardCardModel[]; braboTier?: number; people: AwardPeople; byName: (n: string) => string | undefined }) {
  const division = (t?: number) => (t === undefined ? undefined : tierName(t as Tier) ?? `Division ${t}`);
  // One player's award per division: Brabo's open, the rest folded.
  const folded = cards.filter((c) => c.kind === 'player' && c.tier !== undefined && c.tier !== braboTier);
  const others = cards.some((c) => c.kind === 'player' && c.tier === braboTier) ? 'other ' : '';
  const shown = cards.filter((c) => !folded.includes(c));
  return (
    <div className="b12-aw-list">
      {shown.map((c) => <AwardCard key={c.key} card={c} people={people} byName={byName} division={division(c.tier)} />)}
      {folded.length > 0 && (
        <details className="b12-aw-more">
          <summary>{folded[0].title} in {folded.length === 1 ? `one ${others}division` : `${folded.length} ${others}divisions`}</summary>
          <div className="b12-aw-list">
            {folded.map((c) => <AwardCard key={c.key} card={c} people={people} byName={byName} division={division(c.tier)} />)}
          </div>
        </details>
      )}
    </div>
  );
}

export function WdAwardsView({ issues, extras = EMPTY }: { issues: AwardIssue[]; extras?: Partial<AwardsExtras> }) {
  const x: AwardsExtras = { ...EMPTY, ...extras };
  const people: AwardPeople = { clubOf: x.clubOf, byName: x.people, clubName: clubLabel, ...(x.habits ? { habits: new Set(x.habits) } : {}) };
  const byName = (name: string) => uniqueByName(x.people, name);
  const strays = fillCards(x.fills, issues);
  const leader = x.race[0];
  const days = x.today ? daysToNextFirst(x.today) : undefined;
  const everyCard = [...issues.flatMap((i) => awardCardsFor(i, x.fills)), ...strays.flatMap((g) => g.cards)];
  const usesMarks = everyCard.some((c) => !c.open && !c.fromFill && (c.kind === 'player' || c.kind === 'young'));
  const usesPlaces = everyCard.some((c) => !c.open && !c.fromFill && c.kind === 'manager');

  if (!issues.length && !strays.length) {
    return (
      <div className="b12-aw-page">
        <Arrive>
          <Cabinet title="The first awards are given on the 1st." tall>
            <span>Player, manager and goal of the month for every division, and Brabo's own.</span>
          </Cabinet>
          <div className="b12-aw-count">
            {days !== undefined && <div><b>{days}</b><span>{days === 1 ? 'day to go' : 'days to go'}</span></div>}
            <div><b>{leader ? leader.name : 'No goals yet'}</b><span>{leader ? `leads the goals with ${leader.goals}` : 'this season'}</span></div>
          </div>
          {x.race.length > 0 && <Race rows={x.race} />}
        </Arrive>
      </div>
    );
  }
  return (
    <div className="b12-aw-page">
      <Arrive>
        <Cabinet title={issues[0] ? issueTitle(issues[0]) : 'Awards'}>
          <span>Gold marks an honour.</span>
        </Cabinet>
        {(usesMarks || usesPlaces) && (
          <p className="b12-aw-note">
            {usesMarks && 'Match marks add up the mark out of 10 from each game, so more games earn more marks. '}
            {usesPlaces && 'A manager is measured in places above or below where his club was expected to finish.'}
          </p>
        )}
        {issues.map((issue, index) => (
          <details key={`${issue.date}:${issue.period}`} className="b12-aw-issue" open={index === 0}>
            <summary>{issueTitle(issue)}</summary>
            <Cards cards={awardCardsFor(issue, x.fills)} braboTier={x.braboTier} people={people} byName={byName} />
          </details>
        ))}
        {strays.map((g) => (
          <details key={g.key} className="b12-aw-issue" open={!issues.length}>
            <summary>{g.month ? monthName(g.month) : `Season ${g.season}`}</summary>
            <Cards cards={g.cards} people={people} byName={byName} />
          </details>
        ))}
        {x.race.length > 0 && <Race rows={x.race} />}
      </Arrive>
    </div>
  );
}

const issueTitle = (issue: AwardIssue): string => {
  const m = issueMonth(issue);
  return m ? `${monthName(m)} awards` : `Season ${issue.season} awards`;
};

export function WdAwards() {
  const page = useLiveQuery(loadAwardsPage, []);
  return page ? <WdAwardsView issues={page.issues} extras={page.extras} /> : null;
}
