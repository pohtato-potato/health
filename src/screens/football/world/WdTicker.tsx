import { useLiveQuery } from 'dexie-react-hooks';
import { joinScore } from '../../../football/look/score';
import { FULL_TIME, loadFinalDay, tickerAt, type FinalDay } from '../../../football/world/ticker';
import { Panel, Sect } from '../../../ui/kit/Kit';
import { FAMILIES } from '../../../ui/kit/families';

/** The matches that matter on the last matchday. `minute` runs with Brabo's live match; undefined is full time. */
export function WdTickerView({ day, minute, compact }: { day: FinalDay; minute?: number; compact?: boolean }) {
  const rows = tickerAt(day.matches, minute ?? FULL_TIME, day.sideOf);
  const at = minute === undefined ? 'full time' : `${minute}′`;
  const brabo = day.brabo;
  const list = (
    <ul className="fb-moments" aria-label="The final day">
      {!compact && brabo && (
        <li>
          {day.names(brabo.home)} {brabo.score ? joinScore(brabo.score[0], brabo.score[1]) : 'v'} {day.names(brabo.away)}
          {brabo.score ? '' : ': playing'}
        </li>
      )}
      {rows.map((r) => <li key={r.id}>{day.names(r.home)} {joinScore(r.score[0], r.score[1])} {day.names(r.away)}</li>)}
    </ul>
  );
  if (!rows.length && (compact || !brabo)) return null;
  if (compact) return <aside className="wd-ticker" aria-label="Around the grounds"><b className="fb-lb">Elsewhere, {at}</b>{list}</aside>;
  return (
    <Panel ink={FAMILIES.world.ink}>
      <Sect>The final day</Sect>
      {list}
    </Panel>
  );
}

export function WdTicker({ minute, compact }: { minute?: number; compact?: boolean }) {
  const day = useLiveQuery(async () => (await loadFinalDay()) ?? null, []);
  return day ? <WdTickerView day={day} minute={minute} compact={compact} /> : null;
}
