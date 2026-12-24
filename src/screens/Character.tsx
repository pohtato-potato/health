import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import { useAllDays, useAllEntries, useAllSets, useSessions, useSettings, useSightings, useToday } from '../db/hooks';
import { levelOf, xpFrom } from '../domain/rewards';
import { titleStats } from '../domain/titles';
import { summaries } from '../state/Challenge';
import { useUnlockedIds } from '../ui/Theme';

export function useLevel() {
  const settings = useSettings();
  const days = useAllDays();
  const entries = useAllEntries();
  const sessions = useSessions();
  const unlocked = useUnlockedIds();
  const checkins = useLiveQuery(() => db.checkins.count(), []);
  const today = useToday();
  if (!settings || !days || !entries || !sessions || !unlocked || checkins === undefined) return undefined;
  const all = summaries(settings, days, entries, days.reduce((m, d) => (d.date < m ? d.date : m), today), today);
  const xp = xpFrom([...unlocked], { perfect: all.filter((d) => d.perfect).length, sessions: sessions.filter((s) => s.status === 'done').length, checkins });
  return { ...levelOf(xp), unlocked, settings, days, entries, sessions, all };
}

/** What the titles are judged on, from everything logged. */
export function useTitleStats(lv: ReturnType<typeof useLevel>) {
  const today = useToday();
  const sets = useAllSets();
  const sightings = useSightings();
  const forecasts = useLiveQuery(() => db.forecasts.toArray(), []);
  const usage = useLiveQuery(() => db.usage.where('kind').equals('open').toArray(), []);
  const edits = useLiveQuery(() => db.edits.count(), []);
  const ready = lv && sets && sightings && forecasts && usage && edits !== undefined;
  return useMemo(() => (ready ? titleStats({
    today, settings: lv.settings, days: lv.days, entries: lv.entries, sessions: lv.sessions, sets, sightings, forecasts, usage, edits,
  }) : undefined), [ready, today, lv?.settings, lv?.days, lv?.entries, lv?.sessions, sets, sightings, forecasts, usage, edits]); // eslint-disable-line react-hooks/exhaustive-deps
}
