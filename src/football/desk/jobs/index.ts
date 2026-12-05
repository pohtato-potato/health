// The remaining legacy Desk job.
import type { JobDef, JobId } from '../types';
import { study } from './study';

export const JOBS: JobDef[] = [study];
export const jobById = (id: JobId): JobDef | undefined => JOBS.find((j) => j.id === id);
