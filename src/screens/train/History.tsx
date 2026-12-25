// Every week of training (board 5): seven days across, taller for more sets. Tap one to open it.
import { addDays, weekStart } from '../../domain/dates';
import { fmtDayLong, fmtDayMonth } from '../../domain/format';
import { OTHER_GYM_SESSION } from '../../domain/hevy/save';
import { realSets } from '../../domain/plan';
import { QUICK } from '../../domain/trainLog';
import { go } from '../../router';
import { nSets, sessionName, TrainPage, useTrain } from './shared';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const COLOURS = ['#2f6bff', '#82b4ff', '#f1f7ff'];

export function HistoryPage() {
  const t = useTrain();
  if (!t) return <TrainPage title="History">{null}</TrainPage>;
  const done = t.sessions.filter((s) => s.status === 'done').sort((a, b) => a.startedAt - b.startedAt);
  const count = new Map<string, number>();
  for (const s of realSets(t.sets)) if (!s.drop) count.set(s.sessionId, (count.get(s.sessionId) ?? 0) + 1);
  const workouts = done.filter((s) => s.session !== QUICK).length;
  const weeks = [...new Set(done.map((s) => weekStart(s.date)))].sort().reverse();
  const ids = t.plan?.sessions.map((s) => s.id) ?? [];
  const letter = (id: string) => (id === QUICK ? '+' : id === OTHER_GYM_SESSION && !ids.includes(id) ? 'G' : id.length <= 3 ? id : sessionName(t.plan, id)[0]);
  return (
    <TrainPage title="History" sub={done.length ? `${workouts} ${workouts === 1 ? 'workout' : 'workouts'} since ${fmtDayMonth(done[0].date)}` : undefined}>
      <div className="tl-log-page">
        {!done.length && <p>No workouts saved yet.</p>}
        {weeks.map((from) => {
          const mine = done.filter((s) => weekStart(s.date) === from);
          return (
            <section className="tl-hx" key={from}>
              <div className="tl-weekhd">
                <h3>{fmtDayMonth(from)} to {fmtDayMonth(addDays(from, 6))}</h3>
                <small>{nSets(mine.reduce((n, s) => n + (count.get(s.id) ?? 0), 0))}</small>
              </div>
              <div className="tl-week">
                {DAYS.map((d, i) => {
                  const date = addDays(from, i);
                  return (
                    <div key={i}>
                      {mine.filter((s) => s.date === date).map((s) => {
                        const n = count.get(s.id) ?? 0;
                        return (
                          <button type="button" key={s.id} style={{ height: 44 + Math.min(n, 40) * 3, background: COLOURS[Math.max(0, ids.indexOf(s.session)) % 3] }} aria-label={`${sessionName(t.plan, s.session)}, ${fmtDayLong(s.date)}, ${nSets(n)}`} onClick={() => go('/session/view', { id: s.id })}>
                            {letter(s.session)}
                          </button>
                        );
                      })}
                      <small aria-hidden="true">{d}</small>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </TrainPage>
  );
}
