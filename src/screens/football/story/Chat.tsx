// The dressing room (part 4): the chat, read-only, newest day first, a day's lines grouped by thread.
import { useLiveQuery } from 'dexie-react-hooks';
import { fmtDayShort } from '../../../domain/format';
import type { ChatLine, Speaker } from '../../../football/story4/types';
import { loadChat } from '../../../football/store/story4';
import { Sect } from '../../../ui/kit/Kit';

/** "Mira (head scout)", "Squats (Mechelen)", "Pep (loan)". */
export function speakerTag(s: Speaker): string {
  if (s.role === 'former') return s.club ? `${s.name} (${s.club})` : `${s.name} (former player)`;
  if (s.role === 'mentor') return `${s.name} (loan)`;
  if (s.role === 'staff') return s.club ? `${s.name} (${s.club})` : s.name;
  if (s.role === 'signing') return `${s.name} (signing)`;
  if (s.role === 'captain') return `${s.name} (captain)`;
  return s.name;
}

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

export function ChatView({ lines }: { lines: ChatLine[] }) {
  if (!lines.length) return <div className="lt-story"><p className="k-q">Quiet in the dressing room.</p></div>;
  return (
    <div className="lt-story">
      {chatDays(lines).map((d) => (
        <section key={d.date}>
          <Sect>{fmtDayShort(d.date)}</Sect>
          {d.threads.map((th) => (
            <ul key={th[0].thread} className="lt-list">
              {th.map((l) => <li key={l.id}><b>{speakerTag(l.speaker)}</b> <span>{l.text}</span></li>)}
            </ul>
          ))}
        </section>
      ))}
    </div>
  );
}

export function ChatPage() {
  const lines = useLiveQuery(() => loadChat(), []);
  if (lines === undefined) return null;
  return <ChatView lines={lines} />;
}
