/** The body figure (board 5): front or back, muscles and joints you tap, lettered marks. A list of places does the same without the figure. */
import { useRef, useState } from 'react';
import { addBodyEntry, deleteBodyEntry } from '../../db/actions';
import { db } from '../../db/db';
import { BODY_KINDS, BODY_REGIONS, kindOf, marksOn } from '../../domain/bodyLog';
import type { DayKey } from '../../domain/dates';
import type { BodyEntry, BodyKind } from '../../domain/types';
import { SHAPES } from '../train/atlas';
import { Pick } from './kit';

type Side = 'Front' | 'Back';
type Lr = 'L' | 'R' | 'both';

/** Which body-log part a drawn muscle stands for. Shapes left out (shins, hands, feet) are only drawn. */
const PART_OF: Record<string, string> = {
  chest: 'Chest', obliques: 'Core', abs: 'Core', biceps: 'Arms', triceps: 'Triceps', neck: 'Neck', trapezius: 'Upper back', deltoids: 'Shoulder',
  quadriceps: 'Quads', knees: 'Knee', calves: 'Calves', forearm: 'Forearms', 'upper-back': 'Lats', 'lower-back': 'Lower back', gluteal: 'Glutes',
  hamstring: 'Hamstrings', ankles: 'Ankle', head: 'Eyes or head', hair: 'Eyes or head',
};
const partOf = (key: string, side: Side) => (key === 'adductors' ? (side === 'Front' ? 'Quads' : 'Hamstrings') : PART_OF[key]);

/** Joints as dots: the part, the two x positions and the height, in the drawing's own units. */
const JOINTS: Record<Side, [string, number, number, number][]> = {
  Front: [['Shoulder', 213, 370, 513], ['Elbow', 140, 535, 585], ['Wrist', 85, 690, 640], ['Hip', 285, 690, 440], ['Knee', 302, 990, 422], ['Ankle', 298, 1270, 420]],
  Back: [['Shoulder', 937, 370, 1237], ['Elbow', 864, 535, 1310], ['Wrist', 809, 690, 1365], ['Hip', 1009, 690, 1164], ['Knee', 1026, 990, 1146], ['Ankle', 1022, 1270, 1144]],
};
const DOTTED = new Set(JOINTS.Front.map((j) => j[0]));
const MIDDLE: Record<Side, number> = { Front: 362, Back: 1086 };
const LETTER: Partial<Record<BodyKind, string>> = { sore: 'S', tight: 'T', strain: 'St', pain: 'P' };
const INK: Partial<Record<BodyKind, string>> = { sore: '#ffc98a', tight: '#c9b3ff', strain: '#ff9a76', pain: '#fff1a0' };
export const markOf = (k: BodyKind) => ({ letter: LETTER[k] ?? 'F', ink: INK[k] ?? kindOf(k).ink });
/** The six places shown before "All places". */
const USUAL = ['Shoulder', 'Lower back', 'Knee', 'Elbow', 'Wrist', 'Neck'];

/** A person's left is on the right of the screen from the front, and on the left from behind. */
const onSide = (x: number, view: Side, lr: Lr | undefined) => !lr || lr === 'both' || (x > MIDDLE[view]) === ((lr === 'L') === (view === 'Front'));
const start = (d: string) => d.match(/-?\d*\.?\d+/g)!.slice(0, 2).map(Number) as [number, number];

function Letter({ x, y, kind }: { x: number; y: number; kind: BodyKind }) {
  const m = markOf(kind);
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y} r="40" fill={m.ink} stroke="#e8fbff" strokeWidth="6" />
      <text x={x} y={y + 18} textAnchor="middle" fontSize={m.letter.length > 1 ? 44 : 52} fontWeight="800" fill="#10202e">{m.letter}</text>
    </g>
  );
}

export function BodyMap({ date, entries }: { date: DayKey; entries: BodyEntry[] }) {
  const marks = marksOn(entries, date);
  const [view, setView] = useState<Side>('Front');
  const [sel, setSel] = useState<string>();
  const [side, setSide] = useState<Lr>('both');
  const [all, setAll] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const region = BODY_REGIONS.find((r) => r.part === sel);
  const current = sel ? entries.find((e) => e.id === marks.get(sel)?.id) : undefined;
  const pick = (part: string) => {
    const r = BODY_REGIONS.find((x) => x.part === part)!;
    if (!r.views.includes(view === 'Front' ? 'front' : 'back') && !(part === 'Hip' || part === 'Triceps' || part === 'Calves')) setView(r.views[0] === 'front' ? 'Front' : 'Back');
    setSel(part);
    setSide(marks.get(part)?.side ?? 'both');
    requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };
  const mark = async (kind: BodyKind, lr: Lr = side) => {
    if (!region) return;
    if (current) await deleteBodyEntry(current.id);
    await addBodyEntry({ part: region.part, kind, side: region.paired ? lr : undefined, date, note: current?.note });
  };
  const shapes = SHAPES.filter((q) => q.side === view);
  return (
    <div className="yo-body">
      <Pick label="Side of the body" items={[['Front', 'Front'], ['Back', 'Back']]} value={view} onPick={(v: Side) => { setView(v); setSel(undefined); }} />
      <svg className="yo-fig" viewBox={`${view === 'Front' ? 40 : 764} 60 644 1370`} role="group" aria-label={`${view} of the body. Tap a muscle or a joint, or choose a place from the list below.`}>
        {shapes.map(({ key, paths }) => {
          const part = partOf(key, view);
          const m = part ? marks.get(part) : undefined;
          // A sore knee or shoulder shows on its dot, on the side it was marked.
          const fill = m && !DOTTED.has(part!) ? markOf(m.kind).ink : part && sel === part ? '#f4feff' : part ? '#6d9cc9' : '#4a6a8c';
          return (
            <g key={key} data-part={part} className={part ? `yo-hit${sel === part ? ' sel' : ''}` : undefined} fill={fill} onClick={part ? () => pick(part) : undefined}>
              {paths.map((d) => <path key={d.slice(0, 24)} d={d} />)}
            </g>
          );
        })}
        {JOINTS[view].map(([part, a, y, b]) => [a, b].map((x) => {
          const m = marks.get(part);
          const shown = m && onSide(x, view, m.side);
          return (
            <g key={`${part}${x}`} data-part={part} className="yo-hit" onClick={() => pick(part)}>
              <circle cx={x} cy={y} r="55" fill="transparent" />
              {shown ? <Letter x={x} y={y} kind={m.kind} /> : <circle cx={x} cy={y} r="18" fill={sel === part ? '#fff' : '#0b1b2c'} stroke="#e8fbff" strokeWidth="6" />}
            </g>
          );
        }))}
        {[...marks].filter(([part]) => !DOTTED.has(part)).map(([part, m]) => {
          const at = shapes.filter((q) => partOf(q.key, view) === part).flatMap((q) => q.paths).map(start).find(([x]) => onSide(x, view, m.side));
          return at ? <Letter key={part} x={at[0]} y={at[1]} kind={m.kind} /> : null;
        })}
      </svg>

      <div ref={panel}>
        {!region ? <p className="yo-p yo-hint">Tap a muscle or a joint to say how it feels. Nothing tapped means all good.</p> : (
          <div className="yo-panel" role="group" aria-label={`${region.label}: what kind`}>
            <h3>{region.label}</h3>
            <small>{current ? `Marked ${kindOf(current.kind).label.toLowerCase()} today` : 'Nothing logged today'}</small>
            {region.paired && (
              <div className="yo-pick" role="radiogroup" aria-label="Which side">
                {(['L', 'R', 'both'] as const).map((s) => (
                  <button key={s} type="button" role="radio" aria-checked={side === s} aria-pressed={side === s} onClick={() => { setSide(s); if (current) void mark(current.kind, s); }}>{s === 'L' ? 'Left' : s === 'R' ? 'Right' : 'Both'}</button>
                ))}
              </div>
            )}
            <div className="yo-feels" role="radiogroup" aria-label="Kind">
              {BODY_KINDS.map((k) => (
                <button key={k.id} type="button" role="radio" aria-checked={current?.kind === k.id} className="lk-btn" onClick={() => void mark(k.id)}>
                  <i className="yo-chip" style={{ background: markOf(k.id).ink }} aria-hidden="true">{markOf(k.id).letter}</i>{k.label}
                </button>
              ))}
            </div>
            <label className="yo-form">
              <span>Note</span>
              <input key={current?.id ?? region.part} defaultValue={current?.note ?? ''} disabled={!current} placeholder={current ? 'What made it worse' : 'Choose how it feels first'}
                onBlur={(e) => { if (current) void db.body.update(current.id, { note: e.target.value.trim() || undefined }); }} />
            </label>
            {current && <button type="button" className="lk-btn wide" onClick={() => { void deleteBodyEntry(current.id); setSel(undefined); }}>Clear {region.label.toLowerCase()}</button>}
          </div>
        )}
      </div>

      <h3 className="yo-p">Log without the figure</h3>
      <div className="yo-chips" role="group" aria-label="Body regions">
        {BODY_REGIONS.filter((r) => all || USUAL.includes(r.part) || marks.has(r.part)).map((r) => {
          const m = marks.get(r.part);
          return (
            <button key={r.part} type="button" aria-pressed={sel === r.part} className="lk-btn" onClick={() => pick(r.part)}>
              {m && <i className="yo-chip" style={{ background: markOf(m.kind).ink }} aria-hidden="true">{markOf(m.kind).letter}</i>}
              {r.label}{m ? `, ${kindOf(m.kind).label.toLowerCase()}` : ''}
            </button>
          );
        })}
      </div>
      <button type="button" className="lk-btn wide" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Fewer places' : 'All places'}</button>
    </div>
  );
}
