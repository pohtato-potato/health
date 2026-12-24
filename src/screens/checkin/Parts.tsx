import type { CSSProperties } from 'react';
import type { ReadingKey } from '../../domain/strengthReadings';
import { DecField, IntField, Stepper } from '../../ui/controls';

/** The four-weekly check-in's pure parts (board W8, y8-body). No router here, so they render in tests. */
export type CheckStep = 'photos' | 'tape' | 'tshirt' | 'result';
const STEPS: { id: CheckStep; name: string }[] = [
  { id: 'tape', name: 'Tape' },
  { id: 'photos', name: 'Photos' },
  { id: 'tshirt', name: 'T-shirt' },
  { id: 'result', name: 'Done' },
];

/** The four steps along the top: done ones green, the current one gold and marked, each named in words. */
export function CheckSteps({ at }: { at: CheckStep }) {
  const n = STEPS.findIndex((s) => s.id === at);
  return (
    <ol className="ck-st" aria-label={`Step ${n + 1} of 4`}>
      {STEPS.map((s, k) => (
        <li key={s.id} className={k < n ? 'on' : k === n ? 'now' : undefined} aria-current={k === n ? 'step' : undefined}><i aria-hidden="true" />{s.name}</li>
      ))}
    </ol>
  );
}

/** One tape reading: its name, a yellow tape that slides to the number, the number large between − and + (type it or step it), and last time. */
export function TapeCard({ label, hint, value, onChange, kept, onKeep }: { label: string; hint: string; value: number; onChange: (v: number) => void; kept?: boolean; onKeep?: (keep: boolean) => void }) {
  return (
    <div className="ck-m">
      <span className="ck-m-h">{label}</span>
      <div className="ck-tape" aria-hidden="true"><span style={{ '--x': `${-((value * 100) % 100)}px` } as CSSProperties} /></div>
      <Stepper value={value} onChange={onChange} step={0.1} min={20} max={70} decimals={1} unit="in" size={36} label={label} />
      <span className="ck-m-lt">{hint}</span>
      {onKeep && <button type="button" className="lk-btn wide" aria-pressed={kept} onClick={() => onKeep(!kept)}>{kept ? '✓ Will be saved' : 'Keep this reading'}</button>}
    </div>
  );
}

/** Shoulder to waist in gold, and which way it moved since last time. */
export function RatioCard({ ratio, was }: { ratio: number; was?: number }) {
  const line = was === undefined ? 'Shoulder to waist: your starting point.'
    : `Shoulder to waist, ${ratio > was ? 'up' : ratio < was ? 'down' : 'level'} from ${was.toFixed(2)}.${ratio > was ? ' The V is widening.' : ''}`;
  return <div className="ck-ratio"><b>{ratio.toFixed(2)}</b><span>{line}</span></div>;
}

/** One T-shirt question as five round buttons, 1 to 5, with last time's answer. */
export function TeeRow({ label, last, value, onPick }: { label: string; last?: number; value: number; onPick: (n: number) => void }) {
  return (
    <div className="ck-tee" role="group" aria-label={label}>
      <div className="ck-tee-h">{label}{last !== undefined && <span>last time {last}</span>}</div>
      <div className="ck-tee-d">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={value === n} onClick={() => onPick(n)}>{n}</button>)}
      </div>
    </div>
  );
}

/** Both arms and the strength retest: optional, empty until typed, so a skipped one saves nothing. */
export function ExtraReadings({ values, last, onChange }: { values: Partial<Record<ReadingKey, number>>; last: Partial<Record<ReadingKey, number>>; onChange: (key: ReadingKey, v: number | undefined) => void }) {
  const hint = (k: ReadingKey, unit: string) => (last[k] !== undefined ? `Last time ${last[k]}${unit}` : 'First reading');
  return (
    <div className="ck-m">
      <span className="ck-m-h">Arms and the strength test</span>
      <span className="ck-m-lt">Optional. Every four weeks: arms flexed, then the hang and the chin-ups.</span>
      <div className="grid2">
        <label className="flabel">
          <span className="lbl">Arm, left</span>
          <DecField value={values.armL} onChange={(v) => onChange('armL', v)} placeholder={last.armL !== undefined ? String(last.armL) : 'inches'} label="Arm, left, in inches" />
          <span className="ck-m-lt">{hint('armL', ' in')}</span>
        </label>
        <label className="flabel">
          <span className="lbl">Arm, right</span>
          <DecField value={values.armR} onChange={(v) => onChange('armR', v)} placeholder={last.armR !== undefined ? String(last.armR) : 'inches'} label="Arm, right, in inches" />
          <span className="ck-m-lt">{hint('armR', ' in')}</span>
        </label>
      </div>
      <span className="ck-m-lt">Flexed, at the widest point.</span>
      <div className="grid2">
        <label className="flabel">
          <span className="lbl">Dead hang</span>
          <IntField value={values.hangSeconds} onChange={(v) => onChange('hangSeconds', v)} placeholder={last.hangSeconds !== undefined ? String(last.hangSeconds) : 'seconds'} label="Dead hang, in seconds" />
          <span className="ck-m-lt">{hint('hangSeconds', ' s')}</span>
        </label>
        <label className="flabel">
          <span className="lbl">Chin-ups</span>
          <IntField value={values.chinUps} onChange={(v) => onChange('chinUps', v)} placeholder={last.chinUps !== undefined ? String(last.chinUps) : 'in one go'} label="Chin-ups in one go" />
          <span className="ck-m-lt">{hint('chinUps', '')}</span>
        </label>
      </div>
    </div>
  );
}
