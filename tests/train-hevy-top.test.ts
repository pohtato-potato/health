import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/screens/Train.tsx', 'utf8');

describe('Train: logging from Hevy sits near the top', () => {
  it('has a full-width Hevy button that opens the screenshot reader', () => {
    expect(src).toMatch(/className="tr-hevy" onClick=\{\(\) => go\('\/hevy'\)\}/);
    expect(src).toContain('Log a gym workout from Hevy');
  });
  it('comes straight after the workout picker, before the plan and Start', () => {
    const hevy = src.indexOf('className="tr-hevy"');
    expect(hevy).toBeGreaterThan(src.indexOf('<AlsoChips'));
    expect(hevy).toBeLessThan(src.indexOf('<PlanBand'));
    expect(hevy).toBeLessThan(src.indexOf('className="tr-start"'));
  });
});
