// The jobs available at the desk.
import type { JobDef, JobId } from '../types';
import { academy } from './academy';
import { negotiate } from './negotiate';
import { scout } from './scout';
import { study } from './study';

/** In the order the desk shows them. */
export const JOBS: JobDef[] = [scout, study, negotiate, academy];
export const jobById = (id: JobId): JobDef | undefined => JOBS.find((j) => j.id === id);
