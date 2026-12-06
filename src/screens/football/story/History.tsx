// The history book (part 4): the honours board, then the eras: the habit eras first, then the club's.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { fmtDayMonthFrom } from '../../../domain/format';
import { LEGEND_REASONS } from '../../../football/store/tree';
import { clubEras } from '../../../football/story4/eras';
import type { Era, Part4State } from '../../../football/story4/types';
import { Sect } from '../../../ui/kit/Kit';

type Honour = Part4State['honours'][number];
const mark = (why: string) => (LEGEND_REASONS as Record<string, string>)[why] ?? why;
const span = (e: Era) => `${fmtDayMonthFrom(e.from, e.to)} to ${fmtDayMonthFrom(e.to, e.to)}`;

export function HistoryView({ honours, habit, club, names }: { honours: Honour[]; habit: Era[]; club: Era[]; names: (id: string) => string }) {
  const board = [...honours].sort((a, b) => b.on.localeCompare(a.on));
  const era = (e: Era) => (
    <li key={e.id}>
      <b>{e.name}</b> <span className="k-q">{span(e)}</span>
      {e.best.length > 0 && <span className="k-q"> Best: {e.best.map(names).join(', ')}.</span>}
    </li>
  );
  return (
    <div className="lt-story">
      <Sect>Honours board</Sect>
      {board.length
        ? <ul className="lt-list">{board.map((h) => <li key={h.id}><b>{h.name}</b> <span className="k-q">{mark(h.why)}, {fmtDayMonthFrom(h.on, h.on)}</span></li>)}</ul>
        : <p className="k-q">No honours yet.</p>}
      <Sect>Eras</Sect>
      {habit.length || club.length
        ? <ul className="lt-list">{habit.map(era)}{club.map(era)}</ul>
        : <p className="k-q">No eras yet.</p>}
    </div>
  );
}

export function HistoryPage() {
  const d = useLiveQuery(async () => {
    const [save, seasons, matches, players] = await Promise.all([db.fbSave.get('save'), db.fbSeasons.toArray(), db.fbMatches.toArray(), db.fbPlayers.toArray()]);
    return { save, club: clubEras(seasons, matches), names: new Map(players.map((p) => [p.id, p.name])) };
  }, []);
  if (!d) return null;
  const p4 = d.save?.part4;
  return <HistoryView honours={p4?.honours ?? []} habit={p4?.eras ?? []} club={d.club} names={(id) => d.names.get(id) ?? id} />;
}
