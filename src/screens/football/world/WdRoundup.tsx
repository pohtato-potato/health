import { useLiveQuery } from 'dexie-react-hooks';
import { fmtDayShort } from '../../../domain/format';
import { loadWorldDesk, ROUNDUP_GROUPS, type PrintedIssue } from '../../../football/world/desk';
import { Panel, Sect } from '../../../ui/kit/Kit';
import { FAMILIES } from '../../../ui/kit/families';

export function WdRoundupView({ issues }: { issues: PrintedIssue[] }) {
  if (!issues.length) return <p className="fb-s">No round-up yet.</p>;
  return (
    <>
      {issues.map((issue, index) => (
        <Panel key={issue.date} ink={FAMILIES.world.ink}>
          <details open={index === 0}>
            <summary><time dateTime={issue.date}>{fmtDayShort(issue.date)}</time></summary>
            {issue.items.length === 0 && <p className="fb-s">A quiet three days around the world.</p>}
            {ROUNDUP_GROUPS.map((group) => {
              const items = issue.items.filter((item) => item.group === group.id);
              return items.length > 0 && (
                <section key={group.id}>
                  <Sect>{group.label}</Sect>
                  <ul className="fb-moments">{items.map((item) => <li key={item.id}>{item.text}</li>)}</ul>
                </section>
              );
            })}
          </details>
        </Panel>
      ))}
    </>
  );
}

export function WdRoundup() {
  const data = useLiveQuery(() => loadWorldDesk(), []);
  return data ? <WdRoundupView issues={data.roundups} /> : null;
}
