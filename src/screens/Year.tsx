import { useState } from 'react';
import { almanac, dayOneAgainstToday, firstDay, mostOf, yearReplay, type ReplayFrame } from '../domain/yearPage';
import { addDays } from '../domain/dates';
import { fmtDayMonth } from '../domain/format';
import { DayOne, MonthTiles, YearCounts } from './you/YearParts';
import { spokenLine } from '../domain/voice';
import { Field, HUE } from '../look/Page';
import { useYou } from './you/data';
import { Ln, Loading, YouPage } from './you/kit';
import { YearSquares } from './you/YearSquares';
import { useMonthInput } from './reports/useMonthInput';

function Replay({ frames, onClose }: { frames: ReplayFrame[]; onClose: () => void }) {
  const [n, setN] = useState(0);
  const f = frames[n];
  const last = n === frames.length - 1;
  return (
    <button type="button" className="yu-replay-full" aria-label={last ? 'Close the replay' : 'Next month'} onClick={() => (last ? onClose() : setN(n + 1))}>
      <h2 key={`t${n}`}>{f.title}</h2>
      {f.lines.map((l) => <p key={`${n}${l}`}>{l}</p>)}
      <span className="yu-q">{last ? 'Tap to close' : 'Tap for the next month'}</span>
    </button>
  );
}

/** The year so far: day one against today, a square for every day, the almanac and a replay. */
export function YearPage() {
  const input = useMonthInput();
  const you = useYou();
  const [playing, setPlaying] = useState(false);
  if (!input || !you) return <Loading />;
  const months = almanac(input);
  const lists = mostOf(input);
  const compare = dayOneAgainstToday(input);
  const frames = yearReplay(input);
  const first = firstDay(input);
  const logged = months.reduce((n, m) => n + (m.days ?? 0), 0);
  const km = Math.round(months.reduce((n, m) => n + (m.km ?? 0), 0));
  const sessions = months.reduce((n, m) => n + (m.sessions ?? 0), 0);
  const sets = input.sets.filter((x) => !x.skipped && x.date <= input.today).length;
  const tiles: { month: string; days?: number }[] = months.map((m) => ({ month: m.month, days: m.days ?? 0 }));
  const until = input.settings.goalDate?.slice(0, 7);
  for (let m = addDays(`${input.today.slice(0, 7)}-28`, 7).slice(0, 7); until && m <= until && tiles.length < 12; m = addDays(`${m}-28`, 7).slice(0, 7)) tiles.push({ month: m });
  const line = spokenLine(input.settings, input.today, 'milestone', `year${input.today}`);
  if (playing && frames.length) return <Replay frames={frames} onClose={() => setPlaying(false)} />;
  return (
    <YouPage title="Your year" sub={first ? `${logged} day${logged === 1 ? '' : 's'} logged, from ${fmtDayMonth(first)}` : undefined} parent="/looking" className="yu-page">
      <div className="lk-pad">
        {line && months.length > 0 && <div className="voice">{line}</div>}
        {!months.length && <><h2>Nothing here yet</h2><p className="yo-p">Your year fills in as you log.</p></>}
        {first && <><h3>Day one against today</h3><DayOne first={first} today={input.today} /></>}
        {months.length > 0 && <YearCounts counts={[{ n: logged, what: 'days logged' }, { n: km, what: 'km walked' }, { n: sessions, what: 'sessions' }, { n: sets, what: 'sets' }]} />}
        {frames.length > 0 && <button type="button" className="lk-btn main wide" onClick={() => setPlaying(true)}>Play the replay</button>}
      </div>
      {months.length > 0 && (
        <>
          <Field name="Every day" hue={HUE.back}>
            <YearSquares you={you} />
            <MonthTiles tiles={tiles} />
          </Field>
          <Field name="The first two weeks against the latest" hue={HUE.prog}>
            {compare.map((r) => <Ln key={r.label} name={r.label} sub={`First: ${r.then}`} value={r.now} />)}
          </Field>
          <Field name="The almanac" hue={HUE.meal}>
            {months.map((m) => <div key={m.month} className="lk-ln"><span>{m.label}{(m.empty ? [m.empty] : m.lines).map((l) => <small key={l}>{l}</small>)}</span></div>)}
          </Field>
        </>
      )}
      {lists.map((l) => (
        <Field key={l.title} name={l.title} hue={HUE.night}>
          {l.rows.map((r) => <Ln key={r.name} name={r.name} value={r.value} />)}
        </Field>
      ))}
    </YouPage>
  );
}
