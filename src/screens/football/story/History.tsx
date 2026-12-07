// The history book (part 4): the honours board on wood, the legends as plaques, then the eras: the habit eras first, then the club's.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { fmtDayMonthFrom } from '../../../domain/format';
import { boardLines, legendPlaques, type BoardLine } from '../../../football/look/honours';
import { habitNumbers } from '../../../football/look/room';
import { clubEras } from '../../../football/story4/eras';
import type { Era, Part4State } from '../../../football/story4/types';
import { NameLink } from '../b12/NameLink';
import { Plaques, WoodBoard } from '../b12/story/Board';

type Honour = Part4State['honours'][number];
const span = (e: Era) => `${fmtDayMonthFrom(e.from, e.to)} to ${fmtDayMonthFrom(e.to, e.to)}`;

export function HistoryView({ honours, habit, club, names, board = [], roster }: {
  honours: Honour[]; habit: Era[]; club: Era[]; names: (id: string) => string;
  /** The club's honours from finished, watched things (`boardLines`). */
  board?: BoardLine[];
  /** The habit roster's shirt numbers: a legend or a best player on it gets his number and his link. */
  roster?: ReadonlyMap<string, number>;
}) {
  const person = (id: string) => (roster?.has(id) ? <NameLink kind="habit" id={id}>{names(id)}</NameLink> : names(id));
  const era = (e: Era) => (
    <li key={e.id} className="b12-era">
      <b>{e.name}</b>
      <span>{span(e)}</span>
      {e.best.length > 0 && <span>Best: {e.best.map((id, i) => <span key={id}>{i > 0 && ', '}{person(id)}</span>)}.</span>}
    </li>
  );
  return (
    <div className="b12-hb">
      <WoodBoard lines={board} />
      <Plaques plaques={legendPlaques(honours, roster)} />
      <section className="b12-hb-sec" aria-labelledby="b12-eras-h">
        <h2 className="b12-hb-h" id="b12-eras-h">Eras</h2>
        {habit.length || club.length
          ? <ul className="b12-hb-list">{habit.map(era)}{club.map(era)}</ul>
          : <p className="b12-hb-q">No eras yet.</p>}
      </section>
    </div>
  );
}

export function HistoryPage() {
  const d = useLiveQuery(async () => {
    const [save, seasons, matches, players] = await Promise.all([db.fbSave.get('save'), db.fbSeasons.toArray(), db.fbMatches.toArray(), db.fbPlayers.toArray()]);
    return { save, seasons, matches, club: clubEras(seasons, matches), players, names: new Map(players.map((p) => [p.id, p.name])) };
  }, []);
  if (!d) return null;
  const p4 = d.save?.part4;
  return <HistoryView honours={p4?.honours ?? []} habit={p4?.eras ?? []} club={d.club} names={(id) => d.names.get(id) ?? id}
    board={boardLines(d.seasons, d.matches)} roster={habitNumbers(d.players.map((p) => p.id))} />;
}
