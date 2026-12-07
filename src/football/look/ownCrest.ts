import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import type { CrestOptKey, CrestStep } from '../art/crest';

/** Brabo's own crest: the step and option the owner has, as everywhere else in the app. */
export type OwnCrest = { step: CrestStep; opt: CrestOptKey };

/** The owner's crest from the save; nothing before the club is founded. */
export async function loadOwnCrest(): Promise<OwnCrest | undefined> {
  const crest = (await db.fbSave.get('save'))?.crest;
  return crest ? { step: crest.step, opt: crest.opt } : undefined;
}

let known: OwnCrest | undefined;

/**
 * The owner's crest for a plate that is not handed one. The last one read is kept, so a plate that mounts again does
 * not flash empty; before the first read (and in a test with no database) it is nothing.
 */
export function useOwnCrest(): OwnCrest | undefined {
  const read = useLiveQuery(loadOwnCrest, [], known);
  if (read) known = read;
  return read;
}
