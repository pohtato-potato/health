/** Body: how it feels, the check-in, measurements, photos and the physio summary, on one page. */
import { useLiveQuery } from 'dexie-react-hooks';
import { addBodyEntry, deleteBodyEntry, deleteMeasurement } from '../../db/actions';
import { db } from '../../db/db';
import { useAllDays, useBody, useSessions, useSettings, useToday, useAllSets } from '../../db/hooks';
import { benchmarkProgress } from '../../domain/benchmark';
import { kindOf, labelFor, WHOLE_BODY } from '../../domain/bodyLog';
import { checkInDueDate } from '../../domain/checkinSchedule';
import { addDays, daysBetween } from '../../domain/dates';
import { fmtDayMonth } from '../../domain/format';
import { checkInRows } from '../../domain/strengthReadings';
import type { Measurement } from '../../domain/types';
import { bodyChange, sorted, waistKey } from '../../domain/youStats';
import { Field, HUE } from '../../look/Page';
import { go, openSheet } from '../../router';
import { useToast } from '../../ui/Toasts';
import { physioSummary } from '../Physio';
import { BodyMap, markOf } from './BodyMap';
import { INK, Ln, Loading, YouPage } from './kit';

/** The tape readings in one measurement, in words. */
export const readingWords = (m: Measurement) =>
  [
    m.waistRelaxed !== undefined && `waist ${m.waistRelaxed} in`,
    m.waistStanding !== undefined && `waist tucked ${m.waistStanding} in`,
    m.waistSlouched !== undefined && `waist slouched ${m.waistSlouched} in`,
    m.shoulders !== undefined && `shoulders ${m.shoulders} in`,
    m.armL !== undefined && `left arm ${m.armL} in`,
    m.armR !== undefined && `right arm ${m.armR} in`,
    m.hangSeconds !== undefined && `hang ${m.hangSeconds} s`,
    m.chinUps !== undefined && `${m.chinUps} chin-ups`,
  ].filter(Boolean).join(', ');

/** Waist readings placed by date, with the first and latest written on the line. */
function WaistChart({ readings }: { readings: [string, number][] }) {
  const [first, last] = [readings[0], readings[readings.length - 1]];
  const span = Math.max(1, daysBetween(first[0], last[0]));
  const values = readings.map(([, v]) => v);
  const hi = Math.max(...values), lo = Math.min(...values), range = Math.max(1, hi - lo);
  const x = (d: string) => 24 + (daysBetween(first[0], d) / span) * 290;
  const y = (v: number) => 34 + ((hi - v) / range) * 100;
  return (
    <svg className="yo-chart" viewBox="0 0 354 180" role="img" aria-label={`Waist: ${readings.map(([d, v]) => `${fmtDayMonth(d)} ${v} inches`).join(', ')}`}>
      <polyline points={readings.map(([d, v]) => `${x(d)},${y(v)}`).join(' ')} fill="none" stroke={INK.waist} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      {readings.map(([d, v]) => <circle key={d} cx={x(d)} cy={y(v)} r="5.5" fill="#fff" />)}
      <text x="6" y={y(first[1]) - 14} fontSize="18" fontWeight="800" fill="#fff">{first[1]}</text>
      <text x="348" y={y(last[1]) + 30} textAnchor="end" fontSize="18" fontWeight="800" fill="#fff">{last[1]} in</text>
      <text x="6" y="175" fontSize="17" fill="#cfe3ef">{fmtDayMonth(first[0])}</text>
      <text x="348" y="175" textAnchor="end" fontSize="17" fill="#cfe3ef">{fmtDayMonth(last[0])}</text>
    </svg>
  );
}

export function BodyPage() {
  const today = useToday();
  const settings = useSettings();
  const body = useBody();
  const days = useAllDays();
  const sessions = useSessions();
  const sets = useAllSets();
  const measurements = useLiveQuery(async () => (await db.measurements.toArray()).sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at), []);
  const checkins = useLiveQuery(() => db.checkins.toArray(), []);
  const toast = useToast();
  if (!settings || !body || !days || !sessions || !sets || !measurements || !checkins) return <Loading />;

  const recent = body.filter((e) => e.date >= addDays(today, -14)).sort((a, b) => b.at - a.at);
  const lastCheckIn = checkins.map((c) => c.date).sort().pop();
  const due = checkInDueDate(lastCheckIn, settings.createdAt);
  // The tape is never mixed: relaxed readings if there are two, otherwise tucked.
  const i = { today, settings, days, entries: [], sessions, sets, measurements };
  const key = waistKey(measurements);
  const waistBy = new Map(measurements.flatMap((m) => (m[key] === undefined ? [] : [[m.date, m[key]!] as const])));
  const waist = bodyChange(waistBy);
  const latest = sorted(waistBy).pop();
  const bench = settings.heightCm ? benchmarkProgress(measurements, settings.heightCm, today) : undefined;
  const physio = physioSummary(settings, i.sessions, sets, days, today);
  const listed = [...measurements].reverse().filter((m) => readingWords(m)).slice(0, 6);

  const forget = (text: string, remove: () => unknown, restore: () => unknown) => {
    void remove();
    toast({ text, action: { label: 'Undo', run: () => void restore() } });
  };

  return (
    <YouPage title="Body" sub="How it feels and how it is changing">
      <div className="lk-pad">
        <BodyMap date={today} entries={body} />
        <h3 className="yo-p">The whole body</h3>
        <div className="yo-chips" role="group" aria-label="Whole body">
          {WHOLE_BODY.map((w) => {
            const on = body.find((e) => e.date === today && e.part === w.part && e.kind === 'felt');
            return <button key={w.part} type="button" role="switch" aria-checked={!!on} className="lk-btn" onClick={() => void (on ? deleteBodyEntry(on.id) : addBodyEntry({ part: w.part, kind: 'felt', date: today }))}>{on ? '✓ ' : ''}{w.label}</button>;
          })}
        </div>
      </div>

      <Field name="Check-in" hue="#8fe6f2">
        {due <= today ? (
          <>
            <h3>Due now: tape and photos</h3>
            <ul className="yo-due"><li>Tape measure</li><li>Photos, front, side and back</li><li>T-shirt test and one line</li></ul>
          </>
        ) : <h3>Next on {fmtDayMonth(due)}</h3>}
        <p className="yo-p yo-soft">{lastCheckIn ? `Last one ${fmtDayMonth(lastCheckIn)}.` : 'None yet.'}</p>
        <button type="button" className={`lk-btn wide${due <= today ? ' main' : ''}`} onClick={() => go('/checkin')}>{due <= today ? 'Start the check-in' : 'Open the check-in'}</button>
      </Field>

      <Field name="Measurements" hue={INK.waist}>
        {waist ? (
          <>
            <b className="big lit" style={{ '--c': INK.waist, fontSize: 60 } as React.CSSProperties}>{Math.abs(waist.delta).toFixed(1)}<span className="yo-unit"> in</span></b>
            <p className="yo-p">{waist.delta < 0 ? 'smaller' : waist.delta > 0 ? 'bigger' : 'level'} at the waist since {fmtDayMonth(waist.fromDate!)}, {waist.from} to {waist.to} in.</p>
            <WaistChart readings={sorted(waistBy)} />
          </>
        ) : latest ? <p className="yo-p">Waist {latest[1]} in on {fmtDayMonth(latest[0])}. A second reading shows the change.</p>
          : <p className="yo-p">Waist not logged yet.</p>}
        {bench && <p className="yo-p">Waist to height {bench.current.toFixed(2)}, goal {bench.goal.toFixed(2)}.</p>}
        {checkInRows(measurements).map((r) => <Ln key={r.key} name={r.label} sub={r.change} value={r.value} />)}
        <button type="button" className="lk-btn wide" onClick={() => openSheet('waist')}>Log your waist</button>
        {listed.length > 0 && <h3 className="yo-p">Latest readings</h3>}
        {listed.map((m) => (
          <div key={m.id} className="lk-ln">
            <span>{fmtDayMonth(m.date)}<small>{readingWords(m)}</small></span>
            <button type="button" className="lk-btn" aria-label={`Remove the reading of ${fmtDayMonth(m.date)}`} onClick={() => forget('Reading removed', () => deleteMeasurement(m.id), () => db.measurements.put(m))}>Remove</button>
          </div>
        ))}
      </Field>

      {recent.length > 0 && (
        <Field name="How it felt" hue="#c9b3ff">
          <p className="yo-p yo-soft">The last two weeks.</p>
          {recent.map((e) => (
            <div key={e.id} className="lk-ln">
              {e.kind !== 'felt' && <i className="yo-chip" style={{ background: markOf(e.kind).ink }} aria-hidden="true">{markOf(e.kind).letter}</i>}
              <span>
                {labelFor(e.part)}{e.side && e.side !== 'both' ? ` (${e.side === 'L' ? 'left' : 'right'})` : ''}{e.kind === 'felt' ? '' : `: ${kindOf(e.kind).label.toLowerCase()}`}
                <small>{fmtDayMonth(e.date)}{e.exercise ? `, during ${e.exercise}${e.setNo ? `, set ${e.setNo}` : ''}` : ''}{e.note ? `. ${e.note}` : ''}</small>
              </span>
              <button type="button" className="lk-btn" aria-label={`Remove ${labelFor(e.part)} on ${fmtDayMonth(e.date)}`} onClick={() => forget('Mark removed', () => deleteBodyEntry(e.id), () => db.body.put(e))}>Remove</button>
            </div>
          ))}
        </Field>
      )}

      <Field name="Photos" hue={HUE.tool}>
        <p className="yo-p">Kept on this phone only. Nothing shows here until you open them.</p>
        <button type="button" className="lk-btn wide" onClick={() => go('/photos')}>Open photos</button>
      </Field>

      <Field name="For your physio" hue={HUE.back}>
        <p className="yo-p">{physio.sessions} session{physio.sessions === 1 ? '' : 's'} in the last 8 weeks.</p>
        {physio.groups.map((g) => <Ln key={g.group} name={g.group} sub={g.last ? `Last flagged ${fmtDayMonth(g.last)}` : 'No flags'} value={g.last ? `${daysBetween(g.last, today)} days clear` : 'Clear'} />)}
        <button type="button" className="lk-btn wide" onClick={() => go('/physio')}>Open the summary</button>
      </Field>
    </YouPage>
  );
}
