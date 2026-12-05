import type { DayKey } from '../../domain/dates';
import { PROJECTS, projectById } from '../content/projects';
import type { ProjectDef } from '../content/types';
import { bundleById, isOpen, type BundleState } from '../ground';
import { projectOpen, type Gates } from '../tree/projects';

export interface BuildState {
  queue: string[];
  current?: string;
  /** Last announced shortfall for the queue head. */
  waiting?: number;
}

export const BUILD_QUEUE_LIMIT = 3;
const roundMoney = (m: number) => Math.round(m * 1000) / 1000;
export function buildShortfall(p: ProjectDef, budget: number): number {
  const shortfall = Math.max(0, p.money - budget);
  return roundMoney(shortfall) || shortfall;
}
export const buildPrice = (m: number) => `€${m}m`;

export function buildDays(p: ProjectDef): number {
  return Math.max(1, p.needs.reduce((total, need) => total + need.count, 0));
}

export function daysDone(p: ProjectDef, s?: BundleState): number {
  return p.needs.reduce((total, need) => total + Math.min(s?.progress[need.what] ?? 0, need.count), s?.work ?? 0);
}

export function buildable(g: Gates, bundles: ReadonlyMap<string, BundleState>): ProjectDef[] {
  const ground = { ...g, budget: 0 };
  return PROJECTS.filter((p) => p.source !== 'journey' && !bundles.get(p.id)?.done &&
    (p.source === 'ground' ? isOpen(bundleById(p.id), ground) : projectOpen(p, g)));
}

interface BuildNightResult {
  state: BuildState;
  bundles: Map<string, BundleState>;
  budget: number;
  finished?: string;
  waiting?: number;
}

export function buildNight(s: BuildState, bundles: Map<string, BundleState>, budget: number, date: DayKey, strong: boolean): BuildNightResult {
  const id = s.current ?? s.queue[0];
  if (!id) return { state: s, bundles, budget };
  const queue = s.current ? s.queue : s.queue.slice(1);
  const p = projectById(id);
  const cur = bundles.get(id) ?? { id, progress: {} };
  if (!p || p.source === 'journey' || cur.done) return { state: { queue }, bundles, budget };

  const waiting = cur.paid ? 0 : buildShortfall(p, budget);
  if (waiting > 0) return { state: { ...s, waiting }, bundles, budget, waiting };

  const next: BundleState = { ...cur, paid: cur.paid ?? date, work: (cur.work ?? 0) + (strong ? 2 : 1) };
  const finished = daysDone(p, next) >= buildDays(p);
  if (finished) next.done = date;
  return {
    state: finished ? { queue } : { queue, current: id },
    bundles: new Map(bundles).set(id, next),
    budget: cur.paid ? budget : roundMoney(budget - p.money),
    ...(finished ? { finished: id } : {}),
  };
}
