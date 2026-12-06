import { dayRange, type DayKey } from '../../domain/dates';
import type { FbPlayer, Unit } from '../players/types';
import type { FbSave } from '../store/tables';
import type { Axis } from '../types';

type Candidate = Pick<FbPlayer, 'id' | 'unit' | 'overall' | 'status' | 'name'> & { realId?: string };;

export function pickLeaders(
  players: Iterable<Candidate>, logged: ReadonlyMap<string, ReadonlySet<DayKey>>, from: DayKey, to: DayKey,
): { captain?: string; leaders: Partial<Record<Unit, string>> } {
  const dates = dayRange(from, to);
  const ranked = [...players].filter((p) => p.status === 'squad' && !p.realId).map((player) => {
    const logs = logged.get(player.id);
    let days = 0, streak = 0, longest = 0;
    for (const date of dates) {
      if (logs?.has(date)) {
        days++;
        streak++;
        longest = Math.max(longest, streak);
      } else streak = 0;
    }
    return { player, days, longest };
  }).sort((a, b) => b.days - a.days || b.longest - a.longest || b.player.overall - a.player.overall
    || a.player.name.localeCompare(b.player.name));

  const leaders: Partial<Record<Unit, string>> = {};
  for (const { player } of ranked) leaders[player.unit] ??= player.id;
  return { captain: ranked[0]?.player.id, leaders };
}

export function armbandOf(save: Pick<FbSave, 'captain' | 'part4' | 'switch4'>, date?: DayKey): Axis | undefined {
  if (save.captain !== undefined) return save.captain;
  if (save.switch4 && (date === undefined || date >= save.switch4.on)) return save.part4?.captain?.unit;
  return undefined;
}
