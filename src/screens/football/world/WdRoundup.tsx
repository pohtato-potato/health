import { useLiveQuery } from 'dexie-react-hooks';
import { fmtDayLong, fmtDayMonth } from '../../../domain/format';
import { Painting } from '../../../ui/Painting';
import type { Highlight } from '../../../football/look/worldHighlights';
import { loadWorldRoundup } from '../../../football/look/worldRoundup';
import type { Tile } from '../../../football/look/worldTiles';
import { ROUNDUP_GROUPS, type PrintedIssue, type PrintedItem } from '../../../football/world/desk';
import { Arrive } from '../b12/Parts';
import { Heading, StoryCard } from '../b12/world/Bits';
import { Highlights, rangeLabel, ResultTile } from '../b12/world/RoundupParts';

/** Tiles by day, in the order the issue ranked them; an item with no date keeps its place in a day of its own. */
function byDay(items: PrintedItem[]): { date?: string; items: PrintedItem[] }[] {
  const days: { date?: string; items: PrintedItem[] }[] = [];
  for (const item of items) {
    const day = days.find((d) => d.date === item.date);
    if (day) day.items.push(item);
    else days.push({ date: item.date, items: [item] });
  }
  return days.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

function Issue({ issue, open, tiles, highlights }: { issue: PrintedIssue; open: boolean; tiles: Record<string, Tile>; highlights: Highlight[] }) {
  return (
    <section className="b12-issue">
      <details open={open}>
        <summary className="b12-sum"><time dateTime={issue.date}>{rangeLabel(issue.date)}</time></summary>
        <div className="b12-ib">
          {issue.items.length === 0 && <p className="b12-quiet">A quiet three days around the world.</p>}
          <Highlights list={highlights} />
          {ROUNDUP_GROUPS.map((group) => {
            const items = issue.items.filter((item) => item.group === group.id);
            if (!items.length) return null;
            const shown = items.filter((item) => tiles[item.id]);
            const rest = items.filter((item) => !tiles[item.id]);
            return (
              <section key={group.id} className="b12-sec">
                <Heading>{group.label}</Heading>
                {byDay(shown).map((day) => (
                  <div key={day.date ?? 'x'} className="b12-day">
                    {day.date && <h3 className="b12-h3">{fmtDayLong(day.date)}</h3>}
                    {day.items.map((item) => <ResultTile key={item.id} tile={tiles[item.id]} />)}
                  </div>
                ))}
                {rest.length > 0 && <ul className="b12-list b12-cards">{rest.map((item) => <StoryCard key={item.id} item={item} />)}</ul>}
              </section>
            );
          })}
        </div>
      </details>
    </section>
  );
}

/** Before the first round-up: the press room, and when it comes. */
function NoneYet({ first }: { first?: string }) {
  return (
    <Arrive>
      <section aria-label="Round-up" className="b12-tv">
        <figure className="b12-tvfig">
          <Painting id="fb-room-press" className="b12-tvimg" />
        </figure>
        <div className="b12-lower">
          <p className="b12-quiet">{first ? `The first round-up comes on ${fmtDayMonth(first)}.` : 'No round-up yet.'}</p>
        </div>
      </section>
    </Arrive>
  );
}

export function WdRoundupView({ issues, tiles = {}, highlights = {}, first }: { issues: PrintedIssue[]; tiles?: Record<string, Tile>; highlights?: Record<string, Highlight[]>; first?: string }) {
  if (!issues.length) return <NoneYet first={first} />;
  return (
    <Arrive>
      {issues.map((issue, index) => <Issue key={issue.date} issue={issue} open={index === 0} tiles={tiles} highlights={highlights[issue.date] ?? []} />)}
    </Arrive>
  );
}

export function WdRoundup() {
  const data = useLiveQuery(() => loadWorldRoundup(), []);
  return data ? <WdRoundupView issues={data.issues} tiles={data.tiles} highlights={data.highlights} first={data.first} /> : null;
}
