// The result tile's door into the match (matchday §4, p3-result: Watch or Skip before any score).
// League matches wait on the save (`save.waiting`, oldest first) from 4 am until it is watched or skipped: Watch opens it
// live with its calls; Skip lets the assistant finish it on the best odds and marks it seen. A match the assistant
// finished at the next 4 am is stored unwatched; for that one Watch opens its full-time page and Skip just shows the score.
import { db } from '../../db/db';
import { go } from '../../router';
import { finishManyPaused, finishPaused } from './play';
import { headOf, waitingOf } from './waiting';
import { markMatchWatched } from './save';
import type { FbSave, PausedMatch, StoredMatch } from './tables';

export const matchGate = {
  /** The league match still waiting to be played out, if any. */
  waiting: (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): PausedMatch | undefined => headOf(save),
  /** How many matches wait to be watched or skipped. */
  count: (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): number => waitingOf(save).length,
  /** Watch the waiting match live (before kick-off first). */
  watch: (id: string) => go('/football/match', { live: '1', id }),
  /** The assistant finishes it; resolves with the stored match once the score can be shown. Only that match is marked seen. The id is the match on screen: if another tab finished it, the stored match comes back and no other is touched. */
  skip: async (id: string): Promise<StoredMatch | undefined> => {
    const m = await finishPaused({ how: 'skipped', id });
    if (m) await markMatchWatched(m.id);
    return m;
  },
};

/** Finishes every waiting match but the newest, oldest first, as skipped (the Tonight button for a pile-up). */
export async function skipToLatest(): Promise<void> {
  const save = await db.fbSave.get('save');
  const ids = waitingOf(save).slice(0, -1).map((p) => p.id);
  if (!ids.length) return;
  await finishManyPaused(ids, 'skipped'); // one loaded world, oldest first, one save
  for (const id of ids) await markMatchWatched(id);
}
