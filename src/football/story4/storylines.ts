import { addDays, daysBetween, type DayKey } from '../../domain/dates';
import type { FbPlayer, Unit } from '../players/types';
import type { Beat, Storyline } from './types';

type LineKind = Storyline['kind'];
type Player = Pick<FbPlayer, 'id' | 'name' | 'unit' | 'status' | 'overall' | 'realId' | 'signed'>;

interface StorylinesInput {
  date: DayKey;
  players: Player[];
  logged: Map<string, Set<DayKey>>;
  bests: Set<string>;
  fourth: Record<Unit, number>;
  fourBefore: Set<string>;
  fourNow: Set<string>;
}

export function streakOf(dates: Set<DayKey>, date: DayKey): number {
  let n = 0;
  for (let d = date; dates.has(d); d = addDays(d, -1)) n++;
  return n;
}

export function storylinesDay(prev: Storyline[], i: StorylinesInput): { lines: Storyline[]; beats: Beat[] } {
  const { date } = i;
  const week = addDays(date, -6);
  const window = Array.from({ length: 35 }, (_, n) => addDays(date, -n));
  const beats: Beat[] = [];
  const lines = new Map(prev.map((line) => [line.id, line]));
  const open = new Map<string, Storyline>();
  const eligible = i.players.filter((p) => p.status === 'squad' || p.status === 'reserve');
  const activeIds = new Set(eligible.map((p) => p.id));
  const pushing = new Map<string, Storyline>();
  for (const line of prev) {
    if (line.kind === 'pushing') {
      const latest = pushing.get(line.habitId);
      if (!latest || line.from > latest.from) pushing.set(line.habitId, line);
    }
    if (!line.open) continue;
    if (!activeIds.has(line.habitId)) {
      lines.set(line.id, { ...line, open: false });
      continue;
    }
    open.set(`${line.habitId}:${line.kind}`, line);
  }

  for (const p of eligible) {
    const find = (kind: LineKind) => open.get(`${p.id}:${kind}`);
    const emit = (kind: LineKind, beat: Beat['beat'], weight: number, staysOpen: boolean, n?: number, current = find(kind)) => {
      const from = current?.from ?? date;
      const id = `${p.id}:${kind}:${from}`;
      if (lines.get(id)?.last === date) return;
      const dates = [...(current?.beats ?? []), date];
      lines.set(id, { id, habitId: p.id, kind, from, last: date, beats: dates, open: staysOpen, heat: 0 });
      beats.push({ habitId: p.id, line: kind, beat, weight, ...(n === undefined ? {} : { n }) });
    };

    const dates = i.logged.get(p.id);
    // The longest streak that can emit a milestone is 30 days.
    let streak = 0;
    while (streak < 31 && dates?.has(window[streak])) streak++;
    if (find('streak')) {
      if (streak === 0) emit('streak', 'ended', 25, false);
      else if (streak === 10 || streak === 20 || streak === 30) emit('streak', 'milestone', 30 + streak, true, streak);
    } else if (streak === 5) {
      emit('streak', 'open', 35, true, streak);
    }

    let recent = 0;
    let prior = 0;
    for (const [n, d] of window.entries()) {
      if (!dates?.has(d)) continue;
      if (n < 7) recent++;
      else prior++;
    }
    const mean = prior / 4;
    if (find('slump')) {
      if (recent > 0 && recent >= mean) emit('slump', 'back', 45, false);
    } else if (mean >= 2 && recent < mean / 2) {
      // A slump the four-line cap closed is still running: it reopens quietly instead of being announced again.
      const held = prev.findLast((line) => line.habitId === p.id && line.kind === 'slump' && line.last >= addDays(date, -7));
      if (held) lines.set(held.id, { ...held, last: date, open: true });
      else emit('slump', 'open', 35, true);
    }

    if (i.bests.has(p.id)) emit('best', 'open', 50, false);

    // A single beat on a closed push means it was already announced and then closed quietly.
    const alreadyAnnounced = pushing.get(p.id)?.beats.length === 1;
    if (find('pushing')) {
      if (i.fourNow.has(p.id) && !i.fourBefore.has(p.id)) emit('pushing', 'took', 55, false);
    } else if (p.status === 'reserve' && Math.abs(i.fourth[p.unit] - p.overall) <= 2 && !alreadyAnnounced) {
      emit('pushing', 'closing', 35, true);
    }
    const chase = find('pushing');
    if (chase && p.status === 'reserve' && Math.abs(i.fourth[p.unit] - p.overall) > 2) {
      // The gap grew: the push ends without a word.
      lines.set(chase.id, { ...chase, open: false });
    }

    if (p.realId) {
      const age = daysBetween(p.signed, date);
      if (age === 0) emit('arrival', 'open', 40, true);
      // The line may have been closed by the four-line cap: it is still this arrival's.
      const arrival = find('arrival') ?? lines.get(`${p.id}:arrival:${p.signed}`);
      if (age === 14 && arrival) emit('arrival', 'settled', 40, false, undefined, arrival);
    }
  }

  const heated = [...lines.values()].map((line) => {
    const heat = line.beats.filter((d) => d >= week && d <= date).length;
    return heat === line.heat ? line : { ...line, heat };
  });
  const running = heated.filter((line) => line.open)
    .sort((a, b) => b.heat - a.heat || a.from.localeCompare(b.from));
  const latestPush = new Map<string, Storyline>();
  for (const line of heated) {
    if (line.kind !== 'pushing') continue;
    const latest = latestPush.get(line.habitId);
    if (!latest || line.from > latest.from) latestPush.set(line.habitId, line);
  }
  // Closed lines older than five weeks go, except the newest push per habit (it stops a second announcement).
  const oldest = addDays(date, -35);
  const kept = (line: Storyline) => line.last >= oldest || latestPush.get(line.habitId) === line;
  return {
    lines: [
      ...running.slice(0, 4),
      ...heated.filter((line) => !line.open && kept(line)),
      ...running.slice(4).map((line) => ({ ...line, open: false })).filter(kept),
    ],
    beats,
  };
}
