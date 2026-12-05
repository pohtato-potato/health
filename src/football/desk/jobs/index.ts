// THE JOB LIST. Later forks add their jobs here, one line each (scout, study a target, negotiate, lobby, the cast).
import type { JobDef, JobId } from '../types';
import { academy } from './academy';
import { lobby } from './lobby';
import { negotiate } from './negotiate';
import { scout } from './scout';
import { study } from './study';

/** In the order the desk shows them. */
export const JOBS: JobDef[] = [scout, study, negotiate, lobby, academy];
export const jobById = (id: JobId): JobDef | undefined => JOBS.find((j) => j.id === id);
