// The Chronicle: the storymaster's chapters, newest first, in the history book's wood and gold. Pages show once their night has been
// played. It never shows the queue, the notebook or the wishlist.
import type { DayKey } from '../../../domain/dates';
import { fmtDayMonth } from '../../../domain/format';
import type { MasterState } from '../../../football/master/state';

const shown = (c: MasterState['chapters'][number], lastPlayed?: DayKey) => c.pages.filter((p) => lastPlayed !== undefined && p.on <= lastPlayed).sort((a, b) => b.on.localeCompare(a.on));

export function ChronicleView({ master, lastPlayed }: { master?: MasterState; lastPlayed?: DayKey }) {
  const chapters = [...(master?.chapters ?? [])].sort((a, b) => b.chapter - a.chapter);
  if (!chapters.length) {
    return (
      <div className="b12-ch-wrap">
        <section className="b12-ch" aria-label="No chapter yet">
          <header className="b12-ch-head"><h2>Chapter one is not written yet</h2></header>
          <div className="b12-ch-body">
            <p className="b12-ch-open">The storymaster has not written a chapter yet.</p>
            <p className="b12-ch-page b12-ch-where">When the storymaster sends one, load it in Story, then Settings, under Story pack.</p>
          </div>
        </section>
      </div>
    );
  }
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
            {shown(c, lastPlayed).map((p) => (
              <article key={`${p.on}:${p.title}`} className="b12-ch-page">
                <time dateTime={p.on}>{fmtDayMonth(p.on)}</time>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </article>
            ))}
            {c.pages.length > 0 && shown(c, lastPlayed).length === 0 && <p className="b12-ch-page b12-ch-where">The pages open night by night as they are played.</p>}
          </div>
        </section>
      ))}
    </div>
  );
}
