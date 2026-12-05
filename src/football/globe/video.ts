import type { DayKey } from '../../domain/dates';
import { weakSide, WIDTH_NAME, type Width } from '../matchday';
import type { Opponent } from '../opponent';
import type { World } from '../store/play';
import { on2b } from '../store/switch2b';
import type { FbBundle, FbSave } from '../store/tables';
import { fixturesFor } from '../store/tonight';
import { activeFor, researchedOf } from '../store/tree';
import { VIDEO_ROOM } from '../tape';
import { ruleValue } from '../tree/research';
import type { Axis } from '../types';
import { scoutLine, UNIT_HABIT, weakestUnit } from './scout';

export type VideoDepth = 0 | 1 | 2 | 3 | 4;

export function videoDepth(o: {
  programme: boolean; room: boolean; analyst: boolean; centre: boolean; abroad: boolean; continental: boolean;
}): VideoDepth {
  if (!o.programme) return 0;
  const depth = !o.room ? 1 : !o.analyst ? 2 : !o.centre ? 3 : 4;
  return o.abroad && o.continental && depth < 4 ? (depth + 1) as VideoDepth : depth;
}

export interface VideoReport {
  depth: VideoDepth;
  lines: string[];
  weak?: Width;
  weakUnit?: Axis;
  when?: 'early' | 'late';
}

export function videoReport(
  opp: Pick<Opponent, 'id' | 'shrinks' | 'presses'>, oppName: string, date: DayKey, depth: VideoDepth, pastGoals: number[],
): VideoReport {
  const report: VideoReport = { depth, lines: [] };
  if (depth >= 1) report.lines.push(scoutLine(opp, oppName, date).line);
  if (depth >= 2) {
    report.weak = weakSide(opp.id);
    report.lines.push(`${WIDTH_NAME[report.weak]} is where they leave space.`);
  }
  if (depth >= 3) {
    report.weakUnit = weakestUnit(opp);
    report.lines.push(`Their weakest unit is ${report.weakUnit}. Look to ${UNIT_HABIT[report.weakUnit]} to test it.`);
  }
  if (depth >= 4 && pastGoals.length >= 2) {
    report.when = pastGoals.filter((minute) => minute <= 45).length > pastGoals.length / 2 ? 'early' : 'late';
    report.lines.push(`Against us, they tend to score ${report.when === 'early' ? 'in the first half' : 'after half-time'}.`);
  }
  return report;
}

export function videoDepthFor(save: FbSave, bundles: Iterable<FbBundle>, date: DayKey, continental: boolean): VideoDepth {
  if (!on2b(save, date)) return 0;
  const available = [...bundles].filter((b) => b.done && b.done <= date);
  const rules = activeFor(save, available);
  return videoDepth({
    programme: ruleValue(rules, 'scout-line', 0) > 0,
    room: available.some((b) => b.id === VIDEO_ROOM),
    analyst: ruleValue(rules, 'scout-weak', 0) > 0,
    centre: available.some((b) => b.id === 'training-3'),
    abroad: researchedOf(save).includes('c-abroadloans'),
    continental,
  });
}

/** The fixture cursor has advanced to the one Tonight will show in the morning. */
export function videoNight(w: Pick<World, 'save' | 'season' | 'bundles'>, date: DayKey): void {
  const fixture = fixturesFor(w.save, w.season)[0];
  if (!fixture?.opp || videoDepthFor(w.save, w.bundles.values(), date, fixture.comp === 'continental') < 2) return;
  const log = w.save.videoLog ?? [];
  if (log.some((entry) => entry.day === date && entry.club === fixture.opp)) return;
  w.save.videoLog = [...log, { day: date, club: fixture.opp }];
}
