import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MORE } from '../src/screens/you/more';

describe('More about you', () => {
  it('every row opens a route that exists', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const m of MORE) expect(app).toContain(`'${m.path}':`);
  });
});
