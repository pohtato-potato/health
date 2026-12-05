// One rule hides results (football revamp part 1, section 3): a result is known once its match is stored, and a match is
// stored only when it is finished. A match still in `save.waiting` has no result to show, anywhere.
import type { DayKey } from '../../domain/dates';
import type { FbSave } from './tables';
import { waitingOf } from './waiting';

/** False while the match is waiting to be watched, skipped or finished by the assistant; stored matches are known. */
export const resultKnown = (m: { id: string }, save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null): boolean => !waitingOf(save).some((p) => p.id === m.id);
/** True while any match of that date still waits: the night's result is not known yet. */
export const isPending = (save: Pick<FbSave, 'waiting' | 'paused'> | undefined | null, date: DayKey): boolean => waitingOf(save).some((p) => p.date === date);
