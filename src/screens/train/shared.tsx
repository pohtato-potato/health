// What every Train page stands on: the page in cobalt light, its data, and the two or three parts they share.
import type { ReactNode } from 'react';
import { useAllDays, useAllSetsWithSkips, useBody, useSessions, useSettings, useToday } from '../../db/hooks';
import { findSession, planForKit, type PlanDef } from '../../domain/plan';
import { OTHER_GYM_SESSION } from '../../domain/hevy/save';
import { QUICK } from '../../domain/trainLog';
import { withTrip } from '../../domain/trip';
import type { SetEntry } from '../../domain/types';
import type { Aim } from '../../look/Light';
import { LookPage, PageTop } from '../../look/Page';
import { back } from '../../router';
import './train.css';

export const TRAIN_AIM: Aim = { c: '#2f6bff', d: '#24479c', at: [0.45, 0.3] };
export const TRAIN_HUE = '#8fbcff';

/** A Train page. Give `title` for the pages behind Train; the main page draws its own top. */
export function TrainPage({ title, sub, parent = '/train', children }: { title?: ReactNode; sub?: ReactNode; parent?: string; children: ReactNode }) {
  return (
    <LookPage aim={TRAIN_AIM} follow={false} className="trn">
      {title !== undefined && <PageTop title={title} sub={sub} back={() => back(parent)} stick />}
      {children}
    </LookPage>
  );
}

/** Everything Train reads. Undefined until it has all arrived. */
export function useTrain() {
  const settings = useSettings();
  const sessions = useSessions();
  const sets = useAllSetsWithSkips();
  const days = useAllDays();
  const body = useBody();
  const today = useToday();
  if (!settings || !sessions || !sets || !days) return undefined;
  const plan = settings.plan ? withTrip(planForKit(settings.plan, settings.equipment)) : undefined;
  return { settings, sessions, sets, days, body: body ?? [], today, plan };
}

export function sessionName(plan: PlanDef | undefined, id: string): string {
  return (plan && findSession(plan, id)?.name) || (id === OTHER_GYM_SESSION ? 'Gym workout' : id === QUICK ? 'Extra exercises' : `Session ${id}`);
}

export const nSets = (n: number) => `${n} ${n === 1 ? 'set' : 'sets'}`;

export const Chevron = () => (
  <svg className="tl-chev" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/** The per-set pain tag: Joints and the lighter-week check read it. */
export function PainChips({ value, onChange }: { value: SetEntry['discomfort']; onChange: (v: SetEntry['discomfort']) => void }) {
  return (
    <div className="lk-acts" role="group" aria-label="Did anything feel off on this set?">
      {(['knee', 'wrist'] as const).map((j) => (
        <button type="button" className="lk-btn" key={j} aria-pressed={value === j} onClick={() => onChange(value === j ? undefined : j)}>
          {j === 'knee' ? 'Knee felt off' : 'Wrist felt off'}
        </button>
      ))}
    </div>
  );
}
