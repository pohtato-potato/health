// The congress, read and voted (desk spec §6; Fork 4). Brabo's ballot is a user key (`save.ballot`), so a tap is
// never lost to a match playing. The congress itself sits in play.ts as a new season begins.
import { db } from '../../db/db';
import { ballotFor, OWN_ID, tally, twistsOf, type CongressRecord, type Vote } from '../congress/congress';
import { opinionOf } from '../market/relations';
import { loadRelations } from './market';
import type { FbSave } from './tables';

/** The congress ahead: before the next season. */
export const nextCongress = (save: Pick<FbSave, 'season'>) => save.season + 1;

/** The upcoming ballot and its count using the clubs' current opinions. */
export interface HallMotion { id: string; brabo: Vote; for: number; against: number; abstain: number; passing: boolean }
export async function congressViewOf(save: FbSave): Promise<{ season: number; motions: HallMotion[] }> {
  const season = nextCongress(save);
  const [clubs, rel] = await Promise.all([db.fbClubs.toArray(), loadRelations(save)]);
  const ids = clubs.filter((c) => !c.folded && !c.pool && c.id !== OWN_ID).map((c) => c.id);
  const opinions = new Map(ids.map((id) => [id, opinionOf(rel, id)]));
  const opinion = (id: string) => opinions.get(id) ?? 0;
  const ballot = save.ballot?.[season] ?? {};
  const motions = ballotFor(season).map((m) => {
    const brabo = ballot[m.id] ?? 'abstain';
    const t = tally(m, ids, opinion, brabo);
    return { id: m.id, brabo, for: t.for, against: t.against, abstain: t.abstain, passing: t.passed };
  });
  return { season, motions };
}

/** The last congress, and the twists in force this season. */
export const lastCongress = (save: Pick<FbSave, 'congress' | 'season'>): CongressRecord | undefined => save.congress?.find((c) => c.season === save.season);
export const twistsNow = (save: Pick<FbSave, 'congress' | 'season'>) => twistsOf(save.congress, save.season);

/** Brabo's vote on a motion before the congress. Changeable until the congress sits. */
export async function castVote(season: number, motion: string, vote: Vote): Promise<void> {
  await db.transaction('rw', db.fbSave, async () => {
    const s = await db.fbSave.get('save');
    if (!s || season <= s.season) return;
    await db.fbSave.put({ ...s, ballot: { ...s.ballot, [season]: { ...s.ballot?.[season], [motion]: vote } } });
  });
}
