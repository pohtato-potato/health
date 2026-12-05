import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

describe('Football routes', () => {
  it('every Football path a screen links to is a route in App (no secret 404s)', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    const files = [...walk('src/screens/football'), 'src/screens/today/FootballCard.tsx'].filter((f) => /\.tsx?$/.test(f));
    const used = new Set<string>();
    for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/(?:go\(\s*'|#)(\/football(?:\/[a-z-]+)?)/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(5);
    for (const p of used) expect(app, p).toContain(`'${p}':`);
  });
});

describe('Football route table', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  const fb = readFileSync('src/screens/football/Football.tsx', 'utf8');
  const keys = [...app.matchAll(/^\s*'(\/football[a-z/-]*)':\s*(.*)$/gm)].map((m) => ({ path: m[1], moved: m[2].includes('<Moved') }));

  it('every Football path in App is handled by Football.tsx (none falls through to Tonight)', () => {
    expect(keys.length).toBeGreaterThan(20);
    for (const { path, moved } of keys) {
      if (path === '/football' || moved) continue;
      const parent = path.slice(0, path.lastIndexOf('/'));
      expect(fb.includes(`'${path}'`) || fb.includes(`'${parent}/'`), path).toBe(true);
    }
  });

  it("Settings' Football row opens the Story settings view", () => {
    const s = readFileSync('src/screens/Settings.tsx', 'utf8');
    expect(s).toContain("go('/football/story', { view: 'settings' })");
    expect(s).not.toContain("go('/football/settings')");
  });
});
