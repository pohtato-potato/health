import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../../db/db';
import { useAllDays, useAllEntries, useAllSets, useMeasurements, useSessions, useSettings, useToday } from '../../db/hooks';
import { ACTIVE_ACHIEVEMENTS } from '../../domain/achievements';
import { startDay, type YouInput } from '../../domain/youStats';
import { setStride } from '../../domain/walk';

/** Everything You reads, or undefined while it loads. */
export function useYou(): (YouInput & { start: string }) | undefined {
  const settings = useSettings();
  const today = useToday();
  const days = useAllDays();
  const entries = useAllEntries();
  const sessions = useSessions();
  const sets = useAllSets();
  const measurements = useMeasurements();
  return useMemo(() => {
    if (!settings || !days || !entries || !sessions || !sets || !measurements) return undefined;
    setStride(settings.strideM);
    const input = { today, settings, days, entries, sessions, sets, measurements };
    return { ...input, start: startDay(input) };
  }, [today, settings, days, entries, sessions, sets, measurements]);
}

/** Badges earned so far (retired ones left out), newest first. */
export function useBadges() {
  return useLiveQuery(async () => {
    const got = await db.achievements.toArray();
    const by = new Map(ACTIVE_ACHIEVEMENTS.map((a) => [a.id, a]));
    return got.flatMap((u) => (by.has(u.id) ? [{ ...u, def: by.get(u.id)! }] : [])).sort((a, b) => b.at - a.at);
  }, []);
}
