import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { dayOfLogging } from '../../../domain/dates';
import { fmtDayShort } from '../../../domain/format';
import { on3a } from '../../../football/store/switch3a';
import type { AwardIssue } from '../../../football/store/tables';
import { Panel, Sect } from '../../../ui/kit/Kit';
import { FAMILIES } from '../../../ui/kit/families';

const NAMES = { player: 'Player', boot: 'Golden Boot', young: 'Young player', manager: 'Manager' } as const;
const UNIT = { player: 'marks', boot: 'goals', young: 'marks', manager: 'places' } as const;

export async function loadWorldAwards(): Promise<AwardIssue[]> {
  const save = await db.fbSave.get('save');
  return save && on3a(save, dayOfLogging(Date.now())) ? [...(save.worldAwards ?? [])].sort((a, b) => b.date.localeCompare(a.date)) : [];
}

export function WdAwardsView({ issues }: { issues: AwardIssue[] }) {
  if (!issues.length) return <p className="fb-s">No awards yet. The first come on the 1st of the month.</p>;
  return (
    <>
      {issues.map((issue, index) => (
        <Panel key={`${issue.date}:${issue.period}`} ink={FAMILIES.world.ink}>
          <details open={index === 0}>
            <summary>
              {issue.period === 'season' ? `Season ${issue.season}` : 'Month'} · <time dateTime={issue.date}>{fmtDayShort(issue.date)}</time>
            </summary>
            {issue.awards.map((a) => (
              <section key={`${a.award}:${a.tier ?? ''}`}>
                <Sect>{NAMES[a.award]}{a.tier ? ` · Division ${a.tier}` : ''}</Sect>
                <ol className="fb-moments">
                  {a.ranked.slice(0, 3).map((r) => (
                    <li key={r.id}>{r.name}{r.habit ? ' (a habit)' : ''}: {r.value} {UNIT[a.award]}</li>
                  ))}
                </ol>
              </section>
            ))}
          </details>
        </Panel>
      ))}
    </>
  );
}

export function WdAwards() {
  const issues = useLiveQuery(loadWorldAwards, []);
  return issues ? <WdAwardsView issues={issues} /> : null;
}
