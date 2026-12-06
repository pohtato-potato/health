// The Chronicle: the storymaster's chapters, newest first. Pages show once their night has been played. It never shows the queue,
// the notebook or the wishlist.
import type { DayKey } from '../../../domain/dates';
import { fmtDayMonth } from '../../../domain/format';
import type { MasterState } from '../../../football/master/state';
import { Panel } from '../../../ui/kit/Kit';

export function ChronicleView({ master, lastPlayed }: { master?: MasterState; lastPlayed?: DayKey }) {
  const chapters = [...(master?.chapters ?? [])].sort((a, b) => b.chapter - a.chapter);
  if (!chapters.length) return <div className="lt-story"><p className="k-q">The storymaster has not written a chapter yet.</p></div>;
  return (
    <div className="lt-story">
      {chapters.map((c) => (
        <Panel key={c.chapter} label={`Chapter ${c.chapter}: ${c.title}`}>
          <h2 className="k-title">{c.title}</h2>
          <p className="k-line">{c.opening}</p>
          {c.pages.filter((p) => lastPlayed !== undefined && p.on <= lastPlayed).sort((a, b) => b.on.localeCompare(a.on)).map((p) => (
            <div key={`${p.on}:${p.title}`} className="k-col">
              <b>{p.title}</b>
              <span className="k-q">{fmtDayMonth(p.on)}</span>
              <p className="k-line">{p.text}</p>
            </div>
          ))}
        </Panel>
      ))}
    </div>
  );
}
