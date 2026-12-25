import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/screens/Train.tsx', 'utf8');

describe('Train: logging sits at the top', () => {
  it('has the Hevy import beside the log button, above everything about the plan', () => {
    const hevy = src.indexOf("go('/hevy')}>Import from Hevy</button>\n        <button");
    expect(hevy).toBeGreaterThan(src.indexOf('tl-lead'));
    expect(src.indexOf('tl-log')).toBeLessThan(hevy);
    expect(hevy).toBeLessThan(src.indexOf('name="Your plan"'));
  });
});
