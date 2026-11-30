// The crowd as a meter (board 11): the ground's light and the crowd's noise follow the match's momentum.
// Everything here is pure; the sound itself lives in matchSound.ts and is only made after a tap.
import type { ChanceEvent } from './types';

export interface Spell { side: 'atk' | 'def' | undefined; goal: boolean; past: boolean }

/** Ninety minutes in fifteen six-minute spells, the one reading MomentumStrip draws and the crowd follows. */
export function spells(chances: ChanceEvent[], upTo = 90): Spell[] {
  return Array.from({ length: 15 }, (_, k) => {
    const cs = chances.filter((c) => !c.kept && c.minute > k * 6 && c.minute <= (k + 1) * 6);
    const goal = cs.find((c) => (c.side === 'atk' ? c.ok : !c.ok));
    const side = goal?.side ?? cs[0]?.side;
    return { side, goal: Boolean(goal), past: k * 6 < upTo };
  });
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** 0 (they press) .. 0.5 (even) .. 1 (we press): the last four spells up to `minute`, a goal counting double. */
export function momentumOf(chances: ChanceEvent[], minute: number): number {
  const played = spells(chances, minute).filter((s) => s.past);
  const recent = played.slice(-4);
  const sum = recent.reduce((t, s) => t + (s.side === 'atk' ? 1 : s.side === 'def' ? -1 : 0) * (s.goal ? 2 : 1), 0);
  return clamp01(0.5 + sum / 12);
}

/** How bright the ground's glow is (0..1), rising strictly with momentum. */
export const crowdGlow = (momentum: number): number => 0.9 * clamp01(momentum);

/** How loud the crowd bed is (gain), rising with momentum. */
export const crowdLevel = (momentum: number): number => 0.05 + 0.35 * clamp01(momentum);

/** The bed's gain through a goal: the swell (ours) or groan (theirs) peaks, then settles back to the momentum's own level. */
export function goalRamp(kind: 'swell' | 'groan', momentum: number): { peak: number; rest: number } {
  const rest = crowdLevel(momentum);
  return { peak: Math.max(rest, kind === 'swell' ? 0.55 : 0.3), rest };
}
