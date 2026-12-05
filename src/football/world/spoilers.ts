import type { FbSave, StoredMatch } from '../store/tables';
import { waitingOf } from '../store/waiting';

export function hideUnwatched<T>(
  items: T[],
  matchIdOf: (item: T) => string | null | undefined,
  watched: (id: string) => boolean,
): T[] {
  return items.filter((item) => {
    const id = matchIdOf(item);
    return id == null || watched(id);
  });
}

/** Only IDs known to belong to an unseen Brabo fixture are gated. Other grounds are public. */
export function braboMatchVisibility(matches: StoredMatch[], save?: FbSave | null): (id: string) => boolean {
  const hidden = new Set([
    ...matches.filter((m) => !m.watched).map((m) => m.id),
    ...waitingOf(save).map((p) => p.id),
  ]);
  return (id) => !hidden.has(id);
}
