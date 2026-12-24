import { addDays, daysBetween, type DayKey } from '../domain/dates';
import { fmtDayMonth, fmtDayShort } from '../domain/format';
import { fmtKg } from '../domain/loads';
import { findExercise, type PlanDef } from '../domain/plan';
import type { Day, SetEntry, Settings, TrainingSession } from '../domain/types';
import { bump } from '../db/actions';
import { downloadBlob } from '../db/backup';
import { useAllDays, useAllSets, useSessions, useSettings, useToday } from '../db/hooks';
import { discomfortByExercise } from '../domain/trackStats';
import { realSets } from '../domain/plan';
import { Field, HUE } from '../look/Page';
import { Ln, Loading, YouPage } from './you/kit';
import { useToast } from '../ui/Toasts';
import { doneSessions, flagEvents, nextUp } from '../state/derived';

const WEEKS = 8;

interface Summary {
  from: DayKey;
  to: DayKey;
  events: { date: DayKey; label: string; group: string; where: string }[];
  groups: { group: string; n: number; last?: DayKey }[];
  swaps: { date: DayKey; text: string }[];
  exercises: { name: string; lines: string[] }[];
  notes: { date: DayKey; text: string }[];
  sessions: number;
}

/** What a physio needs: flags, swaps, and how the exercises that load those joints are going. */
export function physioSummary(settings: Settings, sessions: TrainingSession[], sets: SetEntry[], days: Day[], today: DayKey): Summary {
  const plan = settings.plan;
  const from = addDays(today, -7 * WEEKS);
  const done = doneSessions(sessions).filter((s) => s.date >= from);
  const events = flagEvents(plan, sessions, days)
    .filter((e) => e.date >= from)
    .map((e) => ({ date: e.date, label: e.flag.label, group: e.flag.group, where: e.flag.when === 'session' ? 'after a session' : 'morning check' }));
  const groups = [...new Set(plan?.flags.map((f) => f.group) ?? [])].map((g) => {
    const evs = events.filter((e) => e.group === g);
    return { group: g, n: evs.length, last: evs[evs.length - 1]?.date };
  });
  const swaps = done.flatMap((s) => (s.swapped ?? []).map((w) => ({ date: s.date, text: `${exName(plan, w.from)} ${w.to ? `swapped for ${exName(plan, w.to)}` : 'dropped'} (${w.reason.toLowerCase()})` })));
  // Exercises named by the joint checks: the ones asked about the morning after, and the ones with a stop flag.
  const watched = new Set<string>([...(plan?.flags.flatMap((f) => [...(f.after ?? []), ...(f.swap ? [f.swap.from, f.swap.to] : [])]) ?? []), ...(plan?.sessions.flatMap((s) => s.exercises.filter((e) => e.stopFlag).map((e) => e.id)) ?? [])]);
  const exercises = [...watched].map((id) => {
    const xs = sets.filter((x) => x.exerciseId === id && x.date >= from && !x.drop);
    const bySession = [...new Set(xs.map((x) => x.sessionId))].slice(-4);
    const lines = bySession.map((sid) => {
      const ss = xs.filter((x) => x.sessionId === sid).sort((a, b) => a.setNo - b.setNo);
      const kg = ss.find((x) => x.loadKg !== null)?.loadKg;
      return `${fmtDayMonth(ss[0].date)}: ${kg != null ? `${fmtKg(kg)} kg × ` : ''}${ss.map((x) => x.reps ?? `${x.seconds} s`).join(', ')}${ss.some((x) => x.side !== 'both') ? ' (per side)' : ''}`;
    });
    return { name: exName(plan, id), lines };
  });
  const notes = done.filter((s) => s.notes?.trim()).map((s) => ({ date: s.date, text: s.notes!.trim() }));
  return { from, to: today, events, groups, swaps, exercises, notes, sessions: done.length };
}

const exName = (plan: PlanDef | undefined, id: string) => (plan ? findExercise(plan, id)?.name : undefined) ?? id;

export function physioText(s: Summary, name: string): string {
  const out = [`Training and joint summary${name ? ` for ${name}` : ''}`, `${fmtDayShort(s.from)} to ${fmtDayShort(s.to)} · ${s.sessions} sessions`, ''];
  out.push('JOINT FLAGS');
  for (const g of s.groups) out.push(`${g.group}: ${g.n ? `${g.n} flag${g.n === 1 ? '' : 's'}, last on ${fmtDayMonth(g.last!)}` : 'no flags'}`);
  for (const e of s.events) out.push(`  ${fmtDayMonth(e.date)} · ${e.label} (${e.where})`);
  if (s.swaps.length) {
    out.push('', 'SWAPS');
    for (const w of s.swaps) out.push(`  ${fmtDayMonth(w.date)} · ${w.text}`);
  }
  if (s.exercises.length) {
    out.push('', 'EXERCISES THAT LOAD THOSE JOINTS');
    for (const x of s.exercises) {
      out.push(x.name);
      for (const l of x.lines.length ? x.lines : ['not done in this period']) out.push(`  ${l}`);
    }
  }
  if (s.notes.length) {
    out.push('', 'SESSION NOTES');
    for (const n of s.notes) out.push(`  ${fmtDayMonth(n.date)} · ${n.text}`);
  }
  return out.join('\n');
}

export function PhysioPage() {
  const settings = useSettings();
  const sessions = useSessions();
  const sets = useAllSets();
  const days = useAllDays();
  const today = useToday();
  const toast = useToast();
  if (!settings || !sessions || !sets || !days) return <Loading />;
  const s = physioSummary(settings, sessions, sets, days, today);
  const text = physioText(s, settings.name);

  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) await nav.share({ title: 'Training and joint summary', text });
      else downloadBlob(new Blob([text], { type: 'text/plain' }), `health-physio-${today}.txt`);
      void bump('physio');
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast({ text: `Couldn't share: ${(e as Error).message}` });
    }
  };

  const plan = settings.plan;
  const swapsNow = plan ? nextUp(settings, sessions, sets, days)?.swaps ?? [] : [];
  const tags = discomfortByExercise(realSets(sets));
  const nameOf = (id: string) => exName(plan, id);

  return (
    <YouPage title="For your physio" sub={`The last ${WEEKS} weeks, ${s.sessions} session${s.sessions === 1 ? '' : 's'}`} parent="/body">
      <Field name="Joint flags" hue={HUE.meal}>
        {s.groups.length === 0 && <p className="yo-p">Your plan has no joint checks.</p>}
        {s.groups.map((g) => <Ln key={g.group} name={g.group} sub={g.n ? `Last ${fmtDayMonth(g.last!)}, ${daysBetween(g.last!, today)} days ago` : 'No flags'} value={g.n} />)}
        {s.events.map((e, i) => <Ln key={i} name={e.label} sub={`${fmtDayMonth(e.date)}, ${e.where}`} />)}
      </Field>
      {(s.swaps.length > 0 || swapsNow.length > 0) && (
        <Field name="Swaps" hue={HUE.next}>
          {swapsNow.map((w) => <Ln key={w.from} name={`${nameOf(w.from)} is out for ${w.flag.group.toLowerCase()}`} sub={`${nameOf(w.to)} covers it`} />)}
          {s.swaps.map((w, i) => <Ln key={i} name={w.text} sub={fmtDayMonth(w.date)} />)}
        </Field>
      )}
      {s.exercises.length > 0 && (
        <Field name="Exercises that load those joints" hue={HUE.prog}>
          {s.exercises.map((x) => (
            <div key={x.name} className="lk-ln">
              <span>{x.name}{(x.lines.length ? x.lines : ['Not done in this period']).map((l) => <small key={l}>{l}</small>)}</span>
            </div>
          ))}
        </Field>
      )}
      {tags.length > 0 && (
        <Field name="Discomfort, by exercise" hue={HUE.night}>
          {tags.map((t) => <Ln key={t.exercise} name={t.exercise} sub={Object.entries(t.tags).map(([k, n]) => `${k} × ${n}`).join(', ')} />)}
        </Field>
      )}
      <div className="lk-pad">
        <button type="button" className="lk-btn main wide" onClick={share}>Share as text</button>
        <p className="yo-p yo-soft">Shared only when you tap, as plain text. No photos, no food, no weight.</p>
      </div>
    </YouPage>
  );
}
