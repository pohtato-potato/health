// Train's lead (look pass L2; board five "Train: any order, your body, weights you can change", board four's gym and
// home looks): the week in any order, today's pick, the session's exercises with their effort and weights as buttons.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { fmtKg } from '../../domain/loads';
import type { MuscleRow } from '../../domain/trainWeek';
import type { MuscleId } from '../../domain/types';
import { BodyHeat } from '../../ui/BodyMap';
import { Icon } from '../../ui/Icon';
import { Action, Panel } from '../../ui/kit/Kit';
import { WORKOUT_INK, WORKOUT_ON_INK, workoutKey, type WorkoutKey } from '../../ui/inks';
import { Sheet } from '../../ui/Sheet';

/** Sets per muscle in the colours chosen in October: green on target, yellow low, blue high. */
export const MUSCLE_INK = { ok: '#8fc9b0', low: '#e8d27a', high: '#8fb3f0' } as const;
const STATE_WORD = { ok: 'on target', low: 'low', high: 'high' } as const;

export type Place = 'home' | 'gym';
export const placeIcon = (p: Place) => (p === 'gym' ? 'gym' : 'home');

export interface Pick {
  id: string;
  code: string;
  focus: string;
  minutes: number;
  place: Place;
}

/** A workout's fill and the text colour that sits on it; none for a session with no workout colour. */
export function workoutFill(sessionId: string): { key: WorkoutKey; ink: string; on: string } | undefined {
  const key = workoutKey(sessionId);
  return key ? { key, ink: WORKOUT_INK[key], on: WORKOUT_ON_INK[key] } : undefined;
}

/** One of the week's other workouts, drawn as a small cover inside the colour field. */
export interface Cover {
  id: string;
  code: string;
  focus: string;
  minutes: number;
  place: Place;
  /** The weekday it was done this week ("Tue"), when it was. */
  done?: string;
  /** Tappable: still to do this week, or the whole week is done and one can go again. */
  pick: boolean;
}

/**
 * The colour field at the top of Train (spec 4, board 5): the workout picked for today (the next one, unless another was
 * chosen) fills it with its colour; its name huge, its muscles, and the week's other workouts as small covers.
 */
export function WeekLead(p: {
  words: string;
  head: { id: string; code: string; focus: string };
  question: string;
  covers: Cover[];
  onPick: (id: string) => void;
  /** Help and settings, at the field's right. */
  actions?: ReactNode;
}) {
  const fill = workoutFill(p.head.id);
  return (
    <section className={`tr-wfield${fill ? '' : ' plain'}`} style={fill ? { background: fill.ink, color: fill.on } : undefined} data-workout={fill?.key} aria-label="This week">
      <div className="tr-thead">
        <h1 className="k-title lg tr-ttl">Train</h1>
        <span className="tr-actions">{p.actions}</span>
      </div>
      <div className="tr-words-row">
        <b className="tr-words">{p.words}</b>
        <span>any order</span>
      </div>
      <span className="tr-q">{p.question}</span>
      <b className={`tr-mega${p.head.code.length > 4 ? ' long' : ''}`}>{p.head.code}</b>
      <span className="tr-muscles">{p.head.focus}</span>
      {p.covers.length > 0 && (
        <div className="tr-covers" role="group" aria-label="The other workouts this week">
          {p.covers.map((c) => {
            const cf = workoutFill(c.id);
            const style = cf ? ({ '--cv': cf.ink, '--cv-on': cf.on } as CSSProperties) : undefined;
            const said = `${c.code}, ${c.place === 'gym' ? 'at the gym' : 'at home'}: ${c.focus}, ${c.minutes} minutes${c.done ? `. Done ${c.done}` : ''}`;
            const inner = (
              <>
                <span className="tr-cv-code">
                  <Icon name={placeIcon(c.place)} size={18} stroke={1.8} />
                  <b>{c.code}</b>
                </span>
                <span className="tr-cv-sub">{c.done ? `Done ${c.done}` : c.focus}</span>
                {!c.done && <span className="tr-cv-min">{c.minutes} min</span>}
              </>
            );
            const cls = `tr-cover${cf ? '' : ' plain'}${c.done ? ' done' : ''}`;
            return c.pick ? (
              <button key={c.id} type="button" className={cls} style={style} data-workout={cf?.key} aria-label={`${said}. Pick it`} onClick={() => p.onPick(c.id)}>
                {inner}
              </button>
            ) : (
              <div key={c.id} className={cls} style={style} data-workout={cf?.key} role="group" aria-label={said}>
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** "Or" with a repeat of a done workout, or an extra one, as plain chips. */
export function AlsoChips({ also, picked, onPick }: { also: { id: string; label: string }[]; picked: string; onPick: (id: string) => void }) {
  if (!also.length) return null;
  return (
    <div className="tr-or" role="group" aria-label="Or repeat one">
      <span className="k-q">Or</span>
      {also.map((a) => (
        <button key={a.id} type="button" className={`tr-chipbtn${a.id === picked ? ' on' : ''}`} aria-pressed={a.id === picked} onClick={() => onPick(a.id)}>
          {a.label.charAt(0).toUpperCase() + a.label.slice(1)}
        </button>
      ))}
    </div>
  );
}

/** The plan's band in the workout's colour: its name, how long it usually takes, and the plate changes. */
export function PlanBand(p: { id: string; code: string; focus?: string; minutes: number; note: string }) {
  const fill = workoutFill(p.id);
  return (
    <div className={`tr-band${fill ? '' : ' plain'}`} style={fill ? { background: fill.ink, color: fill.on } : undefined} data-workout={fill?.key}>
      <span className="tr-band-l">
        <b className="tr-band-ttl">{p.code}</b>
        {p.focus && <span>{p.focus}</span>}
      </span>
      <span className="tr-band-r">
        <span>
          <b className="fig">{p.minutes}</b> min
        </span>
        <span>{p.note}</span>
      </span>
    </div>
  );
}

export interface ExRow {
  id: string;
  name: string;
  target: string;
  /** Tempo, a lead side: small words after the target. */
  extra?: string;
  effort?: string;
  /** Close to failure (0–1 left) gets the warm ink; stopping short the quiet one. */
  hard?: boolean;
  weight?: { text: string; onTap?: () => void; label: string };
  up?: string;
}

/** One block of exercises: a heading (the load at home, or none), the rows, pairs marked "back to back". */
export function ExerciseBlock({ head, groups, ink }: { head?: ReactNode; groups: ExRow[][]; ink: string }) {
  return (
    <section className="tr-exs" style={{ '--ink': ink } as CSSProperties}>
      {head && <span className="tr-block-h">{head}</span>}
      {groups.map((g, gi) => (
        <div key={g[0].id} className={`tr-group${g.length > 1 ? ' pair' : ''}${gi > 0 ? ' sep' : ''}`}>
          {g.map((r, i) => (
            <div key={r.id}>
              {i > 0 && (
                <span className="tr-b2b">
                  <Icon name="link" size={16} stroke={1.8} />
                  back to back
                </span>
              )}
              <ExerciseLine r={r} />
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** "35 kg" as a big figure and its unit; a word ("find", "body") stays a word. */
function WeightText({ text }: { text: string }) {
  const m = /^(-?[\d.,]+)\s+(.+)$/.exec(text);
  return m ? (
    <>
      <b className="fig">{m[1]}</b>
      <small>{m[2]}</small>
    </>
  ) : (
    <small>{text}</small>
  );
}

function ExerciseLine({ r }: { r: ExRow }) {
  return (
    <div className="tr-ex">
      <span className="k-col tr-ex-text">
        <b>{r.name}</b>
        <span className="tr-ex-sub">
          <span className="k-q">
            {r.target}
            {r.extra ? ` · ${r.extra}` : ''}
          </span>
          {r.effort && <span className={`tr-eff${r.hard ? ' hard' : ''}`}>{r.effort}</span>}
        </span>
      </span>
      {r.weight &&
        (r.weight.onTap ? (
          <button type="button" className="tr-weight" onClick={r.weight.onTap} aria-label={r.weight.label}>
            <WeightText text={r.weight.text} />
          </button>
        ) : (
          <span className="tr-weight still"><WeightText text={r.weight.text} /></span>
        ))}
      {r.up && <span className="tr-up">{r.up}</span>}
    </div>
  );
}

/** The body figure panel: this week's sets per muscle in colour. Tap for the numbers. */
export function BodyPanel({ rows, onOpen }: { rows: MuscleRow[]; onOpen: () => void }) {
  const heat: Partial<Record<MuscleId, number>> = {};
  const tint: Partial<Record<MuscleId, string>> = {};
  for (const r of rows)
    for (const m of r.muscles) {
      heat[m] = r.sets > 0 ? 0.95 : 0.55;
      tint[m] = MUSCLE_INK[r.state];
    }
  const low = rows.filter((r) => r.state === 'low').length;
  return (
    <Panel ink="#ede6da" onClick={onOpen} label={`This week on your body: ${rows.filter((r) => r.state === 'ok').length} on target, ${low} low. Tap for the numbers.`} className="tr-body">
      <span className="tr-body-in">
        <span className="tr-body-fig">
          <BodyHeat heat={heat} tint={tint} label="This week on your body, front and back: green on target, yellow low, blue high" />
        </span>
        <span className="k-col">
          <b>This week on your body</b>
          <span><b style={{ color: MUSCLE_INK.ok }}>Green</b> on target</span>
          <span><b style={{ color: MUSCLE_INK.low }}>Yellow</b> low</span>
          <span><b style={{ color: MUSCLE_INK.high }}>Blue</b> high</span>
          <span className="k-q">Tap for the numbers</span>
        </span>
      </span>
    </Panel>
  );
}

/** Sets per muscle: each row's bar against the plan's range (the dashed marks), the count in its colour. */
export function MuscleBars({ rows }: { rows: MuscleRow[] }) {
  const max = Math.max(16, ...rows.map((r) => Math.max(r.sets, r.hi + 2)));
  return (
    <Panel ink="#9db4d6" className="tr-bars">
      {rows.map((r) => (
        <div key={r.name} className="tr-bar-row" aria-label={`${r.name}: ${r.sets} hard sets, ${STATE_WORD[r.state]}; the plan asks ${r.lo} to ${r.hi}`}>
          <span>{r.name}</span>
          <span className="tr-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (r.sets / max) * 100)}%`, background: MUSCLE_INK[r.state] }} />
            <em style={{ left: `${(r.lo / max) * 100}%` }} />
            <em style={{ left: `${(r.hi / max) * 100}%` }} />
          </span>
          <b className="tr-bar-n" style={{ color: MUSCLE_INK[r.state] }}>{r.sets}</b>
        </div>
      ))}
    </Panel>
  );
}

/**
 * A weight, changed with minus and plus. On Train it holds for next time; during a set it is for good or this set only.
 * `onType` opens the exact-number entry (gym machines, where the stack's own numbers vary).
 */
export function WeightSheet(p: { name: string; kg: number | null; unit: string; step: (kg: number | null, dir: -1 | 1) => number | null; onSave: (kg: number) => void; onClose: () => void; onType?: () => void; note?: string }) {
  const [kg, setKg] = useState<number | null>(p.kg);
  return (
    <Sheet title={p.name} onClose={p.onClose}>
      <div className="tr-wsheet">
        <div className="tr-stepper">
          <button type="button" className="tr-step" aria-label="Lighter" onClick={() => setKg((k) => p.step(k, -1))}>
            <Icon name="minus" size={26} stroke={2.2} />
          </button>
          <span className="tr-stepper-v">
            <b className="fig">{kg === null ? '–' : fmtKg(kg)}</b> {p.unit}
          </span>
          <button type="button" className="tr-step" aria-label="Heavier" onClick={() => setKg((k) => p.step(k, 1))}>
            <Icon name="plus" size={26} stroke={2.2} />
          </button>
        </div>
        {p.note && <span className="k-q">{p.note}</span>}
        {p.onType && (
          <button type="button" className="tr-chipbtn" onClick={p.onType}>
            Type the number
          </button>
        )}
        <Action wide disabled={kg === null || kg === p.kg} onClick={() => kg !== null && p.onSave(kg)}>
          Keep it for next time
        </Action>
      </div>
    </Sheet>
  );
}
