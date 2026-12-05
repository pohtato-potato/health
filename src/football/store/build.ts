import { db } from '../../db/db';
import { dayOfLogging } from '../../domain/dates';
import { buildable, BUILD_QUEUE_LIMIT, type BuildState } from '../build/build';
import { stageIn } from '../pyramid/shape';
import { OWN } from './season';
import { on2b } from './switch2b';
import { builtOf, researchedOf } from './tree';
import type { FbSave } from './tables';

async function editQueue(edit: (builds: BuildState, save: FbSave) => Promise<string[] | undefined> | string[] | undefined) {
  await db.transaction('rw', db.fbSave, db.fbBundles, db.fbSeasons, async () => {
    const save = await db.fbSave.get('save');
    if (!save || !on2b(save, dayOfLogging(Date.now()))) return;
    const builds = save.builds ?? { queue: [] };
    const queue = await edit(builds, save);
    if (!queue) return;
    const next = { ...builds, queue };
    if (queue[0] !== builds.queue[0]) delete next.waiting;
    await db.fbSave.update('save', { builds: next });
  });
}

export const queueBuild = (id: string): Promise<void> => editQueue(async ({ queue, current }, save) => {
  if (queue.length >= BUILD_QUEUE_LIMIT || id === current || queue.includes(id)) return;
  const season = await db.fbSeasons.get(save.season);
  if (!season) return;
  const bundles = new Map((await db.fbBundles.toArray()).map((b) => [b.id, b]));
  const gates = {
    tier: stageIn(season, season.tierOf[OWN]),
    moved: Boolean(save.moved),
    done: builtOf(bundles.values()),
    researched: researchedOf(save),
  };
  if (buildable(gates, bundles).some((p) => p.id === id)) return [...queue, id];
});

export const unqueueBuild = (id: string): Promise<void> => editQueue(({ queue }) => {
  if (queue.includes(id)) return queue.filter((next) => next !== id);
});

export const moveBuildUp = (id: string): Promise<void> => editQueue(({ queue }) => {
  const i = queue.indexOf(id);
  if (i < 1) return;
  const next = [...queue];
  [next[i - 1], next[i]] = [next[i], next[i - 1]];
  return next;
});
