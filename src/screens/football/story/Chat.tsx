// The dressing room (part 4): the chat, read-only. The newest day's lines stand on the painting; earlier days sit below, newest first,
// a day's lines grouped by thread.
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { fmtDayShort } from '../../../domain/format';
import { habitNumbers, roomSplit, speakerColours } from '../../../football/look/room';
import type { ChatLine } from '../../../football/story4/types';
import { loadChat } from '../../../football/store/story4';
import { RoomStage, roomTag, roomWords, speakerTag } from '../b12/story/Room';

export { speakerTag };

/** Lines grouped by day, then by thread (a thread keeps its place at its first line). */
export function chatDays(lines: ChatLine[]): { date: string; threads: ChatLine[][] }[] {
  const days = new Map<string, Map<string, ChatLine[]>>();
  for (const l of lines) {
    const d = days.get(l.date) ?? new Map<string, ChatLine[]>();
    d.set(l.thread, [...(d.get(l.thread) ?? []), l]);
    days.set(l.date, d);
  }
  return [...days].map(([date, t]) => ({ date, threads: [...t.values()] }));
}

const NONE: ReadonlyMap<string, number | undefined> = new Map();

export function ChatView({ lines, numbers = NONE, arrived }: {
  lines: ChatLine[];
  /** The habit roster's shirt numbers; a speaker on it gets his number and a link. */
  numbers?: ReadonlyMap<string, number | undefined>;
  /** Lines that have come in before and so are not animated again; left out, the device's own memory is read. */
  arrived?: ReadonlySet<string>;
}) {
  const { date, stage, below } = roomSplit(lines);
  const colours = speakerColours(stage.map((l) => l.speaker));
  return (
    <div className="b12-rmpage">
      <RoomStage date={date} lines={stage} numbers={numbers} arrived={arrived} colours={colours} />
      {below.length > 0 && (
        <div className="b12-rm-before">
          {chatDays(below).map((d) => (
            <section key={d.date} className="b12-rm-day-sec">
              <h2 className="b12-rm-dh">{fmtDayShort(d.date)}</h2>
              {d.threads.map((th) => (
                <ul key={th[0].thread} className="b12-rm-list">
                  {th.map((l) => <li key={l.id}><b>{roomTag(l.speaker, numbers)}</b> <span>{roomWords(l.text, l.speaker, numbers)}</span></li>)}
                </ul>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function ChatPage() {
  const d = useLiveQuery(async () => ({ lines: await loadChat(), roster: (await db.fbPlayers.toArray()).map((p) => ({ id: p.id, status: p.status })) }), []);
  if (d === undefined) return null;
  return <ChatView lines={d.lines} numbers={habitNumbers(d.roster)} />;
}
