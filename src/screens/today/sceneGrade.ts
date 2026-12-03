// The Today painting's grade (art-led redesign, spec 3): held back (desaturated) while rings are open, gaining colour
// with each ring that closes. A static CSS filter for `Scene`'s `grade`; only a ring moment animates between two of them.

/** The grade for 0 to 4 closed rings. */
const GRADES = [
  'saturate(0.45) brightness(0.88)',
  'saturate(0.6) brightness(0.9)',
  'saturate(0.75) brightness(0.94)',
  'saturate(0.9) brightness(0.97)',
  'saturate(1.1) brightness(1)',
] as const;

export function sceneGrade(closed: number): string {
  return GRADES[Math.max(0, Math.min(GRADES.length - 1, Math.floor(closed)))];
}

/** A perfect day's warm gold grade: where the painting goes in the moment, before it settles to the four-closed grade. */
export const GOLD_GRADE = 'saturate(1.15) brightness(1.08) sepia(0.32)';
