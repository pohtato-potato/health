// The result tile's door into the match (matchday §4, p3-result: Watch or Skip before any score).
// League matches wait on the save (`save.waiting`, oldest first) from 4 am until it is watched or skipped: Watch opens it
// live with its calls; Skip lets the assistant finish it on the best odds and marks it seen. A match the assistant
// finished at the next 4 am is stored unwatched; for that one Watch replays it and Skip just shows the score.
import { db } from '../../db/db';
import { go } from '../../router';
import { finishPaused } from './play';
import { headOf, waitingOf } from './waiting';
import { markNightWatched, markWatched } from './save';
import type { FbSave, PausedMatch, StoredMatch } from './tables';

export const matchGate = {
  /** The league match still waiting to be played out, if any. */
  waiting: (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): PausedMatch | undefined => headOf(save),
  /** How many matches wait to be watched or skipped. */
  count: (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): number => waitingOf(save).length,
  /** Watch the waiting match live (before kick-off first). */
  watch: () => go('/football/match', { live: '1' }),
  /** The assistant finishes it; resolves with the stored match once the score can be shown. Every match of that night is marked seen. */
  skip: async (id?: string): Promise<StoredMatch | undefined> => {
    const m = await finishPaused({ how: 'skipped', ...(id ? { id } : {}) });
    if (m) await markNightWatched(m.date);
    return m;
  },
};

/** Finishes every waiting match but the newest, oldest first, as skipped (the Tonight button for a pile-up). */
export async function skipToLatest(): Promise<void> {
  const save = await db.fbSave.get('save');
  const ids = waitingOf(save).slice(0, -1).map((p) => p.id);
  for (const id of ids) await matchGate.skip(id);
}

/** A finished match nobody has seen yet (the catch-up kind). */
export const storedGate = {
  waiting: (m: Pick<StoredMatch, 'watched'>) => !m.watched,
  watch: (m: Pick<StoredMatch, 'id'>) => go('/football/match', { id: m.id }),
  skip: (m: Pick<StoredMatch, 'id'>) => markWatched(m.id),
  /** The lead match's Skip (the parcel, Today): every Brabo match of its night is marked seen (finding 2, O42). */
  skipNight: (m: Pick<StoredMatch, 'date'>) => markNightWatched(m.date),
};
