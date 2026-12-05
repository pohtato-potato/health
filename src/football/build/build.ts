import type { FbBundle } from '../store/tables';
import type { ProjectDef } from '../content/types';

export function daysDone(p: ProjectDef, s?: FbBundle): number {
  return p.needs.reduce((total, need) => total + Math.min(s?.progress[need.what] ?? 0, need.count), 0);
}
