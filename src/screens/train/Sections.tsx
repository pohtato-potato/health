import { useState } from 'react';
import type { DayKey } from '../../domain/dates';
import { fmtDayMonth, lowerFirst } from '../../domain/format';
import { GROUPS } from '../../domain/muscles';
import type { VolumeRow } from '../../domain/trainView';
import type { MuscleId } from '../../domain/types';
import { BodyHeat } from '../../ui/BodyMap';
import { Icon } from '../../ui/Icon';
import { WORKOUT_INK, WORKOUT_ON_INK, workoutKey } from '../../ui/inks';
import { fmtInt } from '../../domain/format';


/** A section's title on Train: Fraunces on the plain ground, with a quiet aside. */
export function SecHead({ title, aside }: { title: string; aside?: string }) {
  return (
    <div className="tr-sh">
      <h2 className="tr-sh-t">{title}</h2>
      {aside && <span>{aside}</span>}
    </div>
  );
}

/** Around training, first: three figures. Records in gold; sessions this month; the usual session's minutes. */
export function AroundFigures({ records, sessions, monthShort, usualMin }: { records: number; sessions: number; monthShort: string; usualMin?: number }) {
  return (
    <div className="tr-tiles" role="group" aria-label="Training in figures">
      <div className="tr-tile">
        <b className="fig gd">{fmtInt(records)}</b>
        <span>{records === 1 ? 'Record' : 'Records'}</span>
      </div>
      <div className="tr-tile">
        <b className="fig">{sessions}</b>
        <span>Sessions in {monthShort}</span>
      </div>
      {usualMin !== undefined && (
        <div className="tr-tile">
          <b className="fig">{usualMin}</b>
          <span>min, usual</span>
        </div>
      )}
    </div>
  );
}

/** The same session about four weeks ago against the latest. */
export function FourWeeksCard({ name, then, rows }: { name: string; then: DayKey; rows: { name: string; then: string; now: string; up: boolean }[] }) {
  return (
    <div className="lv-card">
      <div className="lv-tr-cardhead">
        <span className="lv-card-h">You, four weeks ago</span>
        <span className="lv-small">
          {name} · {fmtDayMonth(then)}, against last time
        </span>
      </div>
      {rows.map((r) => (
        <div key={r.name} className="lv-row">
          <span className="grow">{r.name}</span>
          <span className="q num tn">{r.then}</span>
          <span className="lv-tr-arrow" aria-label="to">
            <Icon name="arrow" size={16} />
          </span>
          <span className={`num tn${r.up ? ' lv-tr-up' : ''}`}>
            {r.now}
            {r.up && <Icon name="up" size={15} stroke={2.2} />}
          </span>
        </div>
      ))}
    </div>
  );
}

const TINT = { ok: '#6fe0b0', low: '#f5ea6a', high: '#7fc4f0' } as const;
const LABEL: Record<string, string> = { Shoulders: 'Delts' };

/** This week on the body: front and back, coloured by hard sets against the plan, with each count in words. */
export function BodyCard({ rows, line, onOpen }: { rows: VolumeRow[]; line?: string; onOpen: () => void }) {
  // Nothing to colour before the week's first hard set.
  if (!rows.some((r) => r.sets > 0)) return null;
  const heat: Partial<Record<MuscleId, number>> = {};
  const tint: Partial<Record<MuscleId, string>> = {};
  for (const r of rows)
    for (const m of GROUPS.find((g) => g.name === (LABEL[r.name] ?? r.name))?.muscles ?? []) {
      heat[m] = 0.9;
      tint[m] = TINT[r.state];
    }
  return (
    <div className="lv-card">
      <div className="lv-tr-cardhead">
        <span className="lv-card-h">This week on your body</span>
        <button type="button" className="lv-link" onClick={onOpen}>
          Muscle map <Icon name="right" size={16} stroke={2.2} />
        </button>
      </div>
      <span className="lv-small">Hard sets against the plan's target for each group.</span>
      <div className="lv-tr-body">
        <span className="lv-tr-body-fig">
          <BodyHeat heat={heat} tint={tint} label="Hard sets this week, front and back: green on target, yellow low, blue high" />
        </span>
        <span className="lv-tr-legend">
          <span className="ok">on target</span>
          <span className="low">low</span>
          <span className="high">high</span>
        </span>
        <span className="lv-tr-body-list">
          {rows.map((r) => (
            <span key={r.name} className={`lv-tr-body-row ${r.state}`}>
              <span className="grow">{r.name}</span>
              <span className="lv-tr-nums tn"><b className="num tn">{r.sets}</b> /{r.lo}–{r.hi}</span>
              <span className="lv-tr-mark">{r.state === 'ok' ? '✓' : r.state}</span>
            </span>
          ))}
        </span>
      </div>
      {line && <p className="lv-small">{line}</p>}
    </div>
  );
}

/** The latest records, in gold. */
export function RecordsCard({ total, rows, onAll }: { total: number; rows: { what: string; name: string; when: string }[]; onAll: () => void }) {
  if (!rows.length) return null;
  return (
    <section className="tr-sec">
      <div className="tr-sh">
        <h2 className="tr-sh-t">Records</h2>
        <button type="button" className="lv-link" onClick={onAll}>
          All {total} <Icon name="right" size={16} stroke={2.2} />
        </button>
      </div>
      <div className="tr-recs">
        {rows.map((r) => (
          <div key={`${r.name}${r.what}`} className="tr-rec">
            <span className="grow">
              <b className="fig gd">{r.what}</b>
              <small>{r.name}</small>
            </span>
            <span className="lv-tag gold">{r.when}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** This month so far; early in a month, last month's film. */
export function MonthCard({ month, next, m, film, onFilm }: { month: string; next: string; m: { sessions: number; records: number; usualMin?: number; improved?: { name: string; pct: number } }; film: boolean; onFilm: () => void }) {
  if (!m.sessions && !film) return null;
  return (
    <section className="tr-sec">
      <SecHead title={`${month} so far`} aside={`full report on ${next}`} />
      <div className="tr-film">
        <span>
          <b className="fig">{m.sessions}</b> session{m.sessions === 1 ? '' : 's'} · <b className="fig gd">{m.records}</b> record{m.records === 1 ? '' : 's'}
          {m.usualMin !== undefined && (
            <>
              {' '}
              · <b className="fig">{m.usualMin}</b> min, usual session
            </>
          )}
        </span>
      </div>
      {m.improved && (
        <p className="tr-p">
          Most improved: {lowerFirst(m.improved.name)}, up {m.improved.pct}%.
        </p>
      )}
      {film && (
        <button type="button" className="lv-link" onClick={onFilm}>
          Last month’s film <Icon name="right" size={16} stroke={2.2} />
        </button>
      )}
    </section>
  );
}

export interface RecentRow {
  id: string;
  /** The session's id, for its colour. */
  session: string;
  /** Its short name on the cover: H1, G2. */
  code: string;
  /** The weekday it was done. */
  day: string;
  /** Minutes; absent when it was entered after the fact. */
  mins?: number;
  sets: number;
  kg: number;
  short?: boolean;
  records: number;
}

/** The last few sessions: a cover in the workout's colour, the day, then minutes, sets and kg in big figures. */
export function RecentCard({ rows, onOpen }: { rows: RecentRow[]; onOpen: (id: string) => void }) {
  if (!rows.length) return null;
  return (
    <section className="tr-sec">
      <SecHead title="Recent sessions" />
      <div className="tr-sessions">
        {rows.map((r) => {
          const key = workoutKey(r.session);
          const style = key ? { background: WORKOUT_INK[key], color: WORKOUT_ON_INK[key] } : undefined;
          const said = `${r.day}, ${r.code}: ${r.mins === undefined ? 'logged later' : `${r.mins} minutes`}${r.sets > 0 ? `, ${r.sets} set${r.sets === 1 ? '' : 's'}` : ''}${r.kg ? `, ${fmtInt(r.kg)} kilograms moved` : ''}${r.short ? ', short' : ''}${r.records ? `, ${r.records} record${r.records === 1 ? '' : 's'}` : ''}`;
          return (
            <button key={r.id} type="button" className="tr-sx" aria-label={said} onClick={() => onOpen(r.id)}>
              <span className={`tr-cov${key ? '' : ' plain'}`} style={style} data-workout={key}>
                <b>{r.code}</b>
              </span>
              <span className="tr-sb">
                <span className="tr-sd">
                  {r.day}
                  {r.short ? ' · short' : ''}
                  {r.records > 0 && (
                    <i className="tr-recchip">
                      {r.records} record{r.records === 1 ? '' : 's'}
                    </i>
                  )}
                </span>
                <span className="tr-sf">
                  {r.mins === undefined ? (
                    <small className="later">logged later</small>
                  ) : (
                    <>
                      <b className="fig">{r.mins}</b>
                      <small>min</small>
                    </>
                  )}
                  {r.sets > 0 && (
                    <>
                      <b className="fig">{r.sets}</b>
                      <small>set{r.sets === 1 ? '' : 's'}</small>
                    </>
                  )}
                  {r.kg > 0 && (
                    <>
                      <b className="fig">{fmtInt(r.kg)}</b>
                      <small>kg</small>
                    </>
                  )}
                </span>
              </span>
              <span className="q" aria-hidden="true">
                <Icon name="right" size={18} />
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The plan: name, sessions and since when; warm-up and rules folded below. */
export function PlanCard({ name, version, sessions, since, warmup, rules, onOpen }: { name: string; version?: string; sessions: string[]; since: DayKey; warmup?: string; rules: { title: string; text: string }[]; onOpen: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="tr-sec">
      <SecHead title="The plan" />
      <button type="button" className="lv-tr-plan" onClick={onOpen}>
        <span className="lv-tr-plan-name">{name}</span>
        <span className="lv-small">
          {sessions.join(' · ')}
          {version ? ` · version ${version}` : ''} · since {fmtDayMonth(since)} <Icon name="right" size={16} stroke={2.2} />
        </span>
      </button>
      {(warmup || rules.length > 0) && (
        <>
          <button type="button" className="lv-link" aria-expanded={open} onClick={() => setOpen(!open)}>
            Warm-up and rules {open ? '▴' : '▾'}
          </button>
          {open && (
            <div className="lv-small">
              {warmup && (
                <p>
                  <b>Warm-up.</b> {warmup}
                </p>
              )}
              {rules.map((r) => (
                <p key={r.title}>
                  <b>{r.title}.</b> {r.text}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
