import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { clubById, rememberClubs } from '../../../football/data/load';
import { hiddenPlayerGoals } from '../../../football/store/league';
import { OWN } from '../../../football/store/season';
import type { Person } from '../../../football/world/types';

interface PersonData {
  person: Person;
  clubs: Map<string, string>;
  seasons: { id: number; goals?: number; rating?: number }[];
}

export async function loadWorldPerson(id: string): Promise<PersonData | null> {
  return db.transaction('r', [db.fbPeople, db.fbSeasons, db.fbClubs, db.fbSave, db.fbMatches], async () => {
    const person = await db.fbPeople.get(id);
    if (!person || person.kind === 'manager' || person.sackedSeason !== undefined) return null;
    const save = await db.fbSave.get('save');
    const seasons = await db.fbSeasons.orderBy('id').reverse().toArray();
    const matches = await db.fbMatches.toArray();
    const hidden = hiddenPlayerGoals(matches, save);
    rememberClubs(await db.fbClubs.toArray());
    const clubs = new Map(person.clubs.map(({ clubId }) => {
      if (clubId === OWN || clubId === 'brabo') return [clubId, 'Brabo United'];
      try { return [clubId, clubById(clubId).name]; } catch { return [clubId, clubId]; }
    }));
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
    return { person, clubs, seasons: history };
  });
}

export function WdPersonView({ data }: { data: PersonData }) {
  const { person, clubs, seasons } = data;
  return <article className="fb-club">
    <header className="fb-clubhd">
      <div className="fb-col">
        <h2 className="fb-t">{person.name}</h2>
        <span className="fb-s">{[person.position, person.retired !== null ? `Retired in season ${person.retired}` : clubs.get(person.clubId ?? '')].filter(Boolean).join(' · ')}</span>
      </div>
    </header>
    <section className="fb-card" aria-label="Clubs">
      <span className="fb-lb">Clubs</span>
      {person.clubs.length === 0 ? <span className="fb-s">No clubs on record.</span> :
        <ul className="fb-moments">{[...person.clubs].reverse().map((c) => <li key={`${c.clubId}:${c.from}`}>
          <a href={`#/football/club-page?id=${encodeURIComponent(c.clubId === 'brabo' ? OWN : c.clubId)}&from=world`}>{clubs.get(c.clubId)}</a>
          {' · '}{c.from}{c.to ? ` to ${c.to}` : ' to present'}
        </li>)}</ul>}
    </section>
    <section className="fb-card" aria-label="Season record">
      <span className="fb-lb">Season record</span>
      {seasons.length === 0 && <span className="fb-s">No seasons on record.</span>}
      {seasons.map(({ id, goals, rating }) => <div key={id} className="fg-row">
        <b>Season {id}</b>
        <span>{[goals === undefined ? undefined : `${goals} ${goals === 1 ? 'goal' : 'goals'}`, rating === undefined ? undefined : `Rating ${rating}/100`].filter(Boolean).join(' · ') || 'Statistics unavailable'}</span>
      </div>)}
    </section>
  </article>;
}

export function WdPerson({ id }: { id: string }) {
  const data = useLiveQuery(() => loadWorldPerson(id), [id]);
  if (data === undefined) return null;
  return data ? <WdPersonView data={data} /> : <p className="fb-s">Player not found.</p>;
}
