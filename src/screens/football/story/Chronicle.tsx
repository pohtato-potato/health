// The Chronicle: the storymaster's chapters, newest first, in the history book's wood and gold. Pages show once their night has been
// played. It never shows the queue, the notebook or the wishlist.
import type { DayKey } from '../../../domain/dates';
import { fmtDayMonth } from '../../../domain/format';
import type { MasterState } from '../../../football/master/state';

export function ChronicleView({ master, lastPlayed }: { master?: MasterState; lastPlayed?: DayKey }) {
  const chapters = [...(master?.chapters ?? [])].sort((a, b) => b.chapter - a.chapter);
  if (!chapters.length) return <div className="b12-ch-wrap"><p className="b12-ch-none">The storymaster has not written a chapter yet.</p></div>;
  return (
    <div className="b12-ch-wrap">
      {chapters.map((c) => (
        <section key={c.chapter} className="b12-ch" aria-label={`Chapter ${c.chapter}: ${c.title}`}>
          <header className="b12-ch-head">
            <h2>{c.title}</h2>
            <span>Chapter {c.chapter}</span>
          </header>
          <div className="b12-ch-body">
            <p className="b12-ch-open">{c.opening}</p>
            {c.pages.filter((p) => lastPlayed !== undefined && p.on <= lastPlayed).sort((a, b) => b.on.localeCompare(a.on)).map((p) => (
              <article key={`${p.on}:${p.title}`} className="b12-ch-page">
                <time dateTime={p.on}>{fmtDayMonth(p.on)}</time>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
