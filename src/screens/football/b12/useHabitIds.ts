import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';

const NONE: ReadonlySet<string> = new Set();

/** The habit players that have a page (a row in the club's players). Empty until it has loaded, so no dead link shows. */
export function useHabitIds(): ReadonlySet<string> {
  return useLiveQuery(async () => new Set(await db.fbPlayers.toCollection().primaryKeys() as string[]), []) ?? NONE;
}
