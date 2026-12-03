// Part 9 fix pass: gold is for records, only moments move, the goal's push ends with the goal, one --sans, the missing
// match says so, and a gym workout from outside the plan reads as one.
import 'fake-indexeddb/auto';
import '../football/helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { matchFor, NoMatch } from '../../src/screens/football/Football';
import { codeOf } from '../../src/screens/Train';
import { RecentCard, type RecentRow } from '../../src/screens/train/Sections';

const css = (f: string) => readFileSync(`src/styles/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = (s: string) => [...s.matchAll(/([^{}@]+)\{([^{}]*)\}/g)].flatMap((m) => m[1].split(',').map((sel) => ({ sel: sel.trim(), body: m[2] })));
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('1: the call tag is not gold', () => {
  const body = rulesOf(css('match-art.css')).find((r) => r.sel === '.mx-calltag')!.body;
  const bg = /background:\s*(#[0-9a-f]{6})/i.exec(body)![1], fg = /color:\s*(#[0-9a-f]{6})/i.exec(body)![1];
  it('is not the gold, and its text keeps 4.5 to 1', () => {
    expect(bg.toLowerCase()).not.toBe('#f2c46d');
    expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('2: no ambient loops on the redesigned screens or the tab bar', () => {
  // Only the ring closing, the live match and a goal move. Each allowed loop is named and says why.
  const ALLOWED: Record<string, string[]> = {
    'goal-recipe.css': ['.cf-ring circle'], // the goal sequence
    'look-tonight.css': ['.lt-flood', '.lt-steps i.now'], // the floodlight on the live chance stage; the season steps (not yet redesigned)
    'train.css': ['.lv-rays'], // the live record screen (not yet redesigned)
  };
  const loops = (f: string, only?: RegExp) => rulesOf(css(f)).filter((r) => /\binfinite\b/.test(r.body) && (!only || only.test(r.sel))).map((r) => r.sel).filter((s) => !(ALLOWED[f] ?? []).includes(s));
  it.each(['today.css', 'today-art.css', 'train.css', 'train-art.css', 'tonight-art.css', 'look-tonight.css', 'match-art.css', 'goal-recipe.css'])('%s declares no infinite animation outside the allowed moments', (f) => {
    expect(loops(f)).toEqual([]);
  });
  it.each(['app.css', 'motion.css'])('%s: the tab bar and the resume pill do not loop', (f) => {
    expect(loops(f, /fb-tabmark|tabbar|resume/)).toEqual([]);
  });
});

describe('3: the goal painting finishes its push with the goal', () => {
  it('runs from --g-paint for exactly the time left to --g-end', () => {
    const body = rulesOf(css('match-art.css')).find((r) => r.sel === '.mx-gpaint')!.body;
    expect(body).toContain('mx-push calc(var(--g-end) - var(--g-paint))');
    expect(body).toMatch(/var\(--g-paint\) both/);
  });
});

describe('4: --sans is declared once, as Atkinson Hyperlegible', () => {
  it('only app.css declares it', () => {
    const files = ['app.css', 'kit.css', 'tokens.css', 'fonts.css', 'football.css', 'today.css', 'train.css'];
    const decl = files.filter((f) => /--sans\s*:/.test(css(f)));
    expect(decl).toEqual(['app.css']);
    expect(css('app.css')).toMatch(/--sans:\s*'Atkinson Hyperlegible Next'/);
  });
});

describe('5/6: no plate on Today’s ring line, a sentence-case Tonight label, a 30 px crest slot', () => {
  it('.td-ringmore is not a box', () => {
    const body = rulesOf(css('today-art.css')).find((r) => r.sel === '.td-ringmore')!.body;
    expect(body).not.toMatch(/background|border-radius|padding/);
  });
  it('.lth-lbl is sentence case, normal weight, 14 px or more', () => {
    const body = rulesOf(css('tonight-art.css')).find((r) => r.sel === '.lth-lbl')!.body;
    expect(body).not.toMatch(/uppercase|letter-spacing/);
    expect(body).toMatch(/font:\s*400 14px/);
  });
  it('the table’s crest plate is no wider than before (30 px)', () => {
    const f = css('football.css');
    expect(f).toContain('grid-template-columns: 22px 30px minmax(0, 1fr) auto auto');
    expect(f).toMatch(/\.fb-tcrest \{ width: 30px; height: 30px; \}/);
  });
});

describe('7: a match that is not in the history says so', () => {
  beforeEach(() => { setDatabase(new HealthDB(`p9-match-${Math.random()}`)); });
  it('the lookup gives null for an unknown id (never undefined, which is "still loading")', async () => {
    await db.open();
    expect(await matchFor('no-such-match')).toBeNull();
    expect(await matchFor(null)).toBeNull();
  });
  it('shows the message and a way back', () => {
    const out = html(<NoMatch asked />);
    expect(out).toContain('That match isn&#x27;t in your history.');
    expect(out).toContain('Back to Football');
    expect(html(<NoMatch asked={false} />)).not.toContain('Back to Football');
  });
});

describe('8: a gym workout from outside the plan', () => {
  const row = (over: Partial<RecentRow>): RecentRow => ({ id: 's1', session: 'G', code: 'Gym', day: 'Sunday', mins: 75, sets: 0, kg: 0, records: 0, ...over });
  const plan = { sessions: [{ id: 'G1', name: 'Gym 1' }] } as unknown as Parameters<typeof codeOf>[0];
  it('"G" is called Gym', () => {
    expect(codeOf(plan, 'G')).toBe('Gym');
    expect(codeOf(plan, 'G1')).not.toBe('Gym');
  });
  it('with no sets it shows the minutes only', () => {
    const out = html(<RecentCard rows={[row({})]} onOpen={() => {}} />);
    expect(out).toContain('>75<');
    expect(out).toContain('min');
    expect(out).not.toMatch(/>0</);
    expect(out).not.toContain('>set');
    expect(out).not.toContain('0 set');
  });
  it('with sets it still shows sets and kg', () => {
    const out = html(<RecentCard rows={[row({ sets: 12, kg: 3000 })]} onOpen={() => {}} />);
    expect(out).toContain('>12<');
    expect(out).toContain('>set');
    expect(out).toContain('>kg<');
  });
});
