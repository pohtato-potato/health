// Part 6, spec 6.3: the goal "From the dark" (replaces the scene/recipe goal pages of g23 and boards 10 and 14).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GOAL_INK, GOAL_MS, GoalDark } from '../../src/screens/football/match/GoalDark';
import { CornerBug } from '../../src/screens/football/match/Corner';
import type { BugSide } from '../../src/screens/football/match/Broadcast';

const own = (n: number): BugSide => ({ name: 'Brabo', short: 'BRA', crest: '<svg class="own-crest"></svg>', n, ours: true });
const opp = (n: number): BugSide => ({ name: 'Harbour Town', short: 'HAR', crest: '<svg class="opp-crest"></svg>', n, ours: false });
const base = { minute: 71, line: 'Test Striker is first to it. 71′.', crest: '<svg class="own-crest"></svg>', sides: [opp(1), own(2)] as [BugSide, BugSide], drop: { side: 1 as const, from: 1 }, onOn: () => {} };

describe('The goal, from the dark (6.3)', () => {
  it('lasts about four seconds, the beats strictly in the spec order', () => {
    const order = ['dark', 'light', 'ring', 'crest', 'line', 'beat', 'paint', 'end'] as const;
    for (let i = 1; i < order.length; i++) expect(GOAL_MS[order[i]], `${order[i]} after ${order[i - 1]}`).toBeGreaterThan(GOAL_MS[order[i - 1]]);
    expect(GOAL_MS.end).toBeGreaterThanOrEqual(3500);
    expect(GOAL_MS.end).toBeLessThanOrEqual(4500);
    // The score lands (the beat) before the painting rises behind it.
    expect(GOAL_MS.beat).toBeLessThan(GOAL_MS.paint);
  });

  it('the markup is those beats in order, and the CSS times each from its own variable', () => {
    const out = renderToStaticMarkup(<GoalDark {...base} />);
    const at = (s: string) => out.indexOf(s);
    // dark, then the light, then the ring, the crest, the minute and line, the score, the bug, the button.
    const seq = ['mx-gdark', 'mx-glight', 'mx-gring', 'mx-gcrest', 'mx-gmin', 'mx-gline', 'mx-gscore', 'mx-bug', 'mx-gon'].map(at);
    expect(seq.every((n) => n >= 0)).toBe(true);
    expect([...seq].sort((a, b) => a - b)).toEqual(seq);
    for (const v of ['light', 'ring', 'crest', 'line', 'beat', 'paint', 'end']) expect(out).toContain(`--g-${v}:${GOAL_MS[v as keyof typeof GOAL_MS]}ms`);
    const css = readFileSync('src/styles/match-art.css', 'utf8');
    expect(css).toMatch(/\.mx-glight \{[^}]*var\(--g-light\)/);
    expect(css).toMatch(/\.mx-gring \{[^}]*var\(--g-ring\)/);
    expect(css).toMatch(/\.mx-gcrest \{[^}]*var\(--g-crest\)/);
    expect(css).toMatch(/\.mx-gtext \{[^}]*var\(--g-line\)/);
    expect(css).toMatch(/\.mx-gscore \{[^}]*var\(--g-beat\)/);
    expect(css).toMatch(/\.mx-gpaint \{[^}]*var\(--g-paint\)/);
    expect(css).toMatch(/@keyframes mx-beat/);
  });

  it('shows the minute, the scorer line, the crest and the new score, in the orange ink', () => {
    const out = renderToStaticMarkup(<GoalDark {...base} />);
    expect(out).toContain('class="mx-goal us"');
    expect(out).toContain(`--mx-ink:${GOAL_INK.us}`);
    expect(GOAL_INK.us).toBe('var(--res-win)');
    expect(out).toContain('71′');
    expect(out).toContain('Test Striker is first to it. 71′.');
    expect(out).toContain('own-crest');
    expect(out).toContain('1–2');
    expect(out).toContain('role="alert"');
    expect(out).toContain('Carry on');
  });

  it('has no bursts, confetti, canvas or comic shapes', () => {
    const out = renderToStaticMarkup(<GoalDark {...base} tag="LATE WINNER" />);
    expect(out).not.toMatch(/<canvas|<polygon|burst|confetti|stamp|spark/);
    const css = readFileSync('src/styles/match-art.css', 'utf8');
    expect(css).not.toMatch(/burst|confetti|stamp|spark/);
    expect(out).toContain('LATE WINNER');
  });

  it('their goal is the same staging in the rose ink, with their crest', () => {
    const out = renderToStaticMarkup(<GoalDark {...base} theirs crest='<svg class="opp-crest"></svg>' line="Harbour Town score." sides={[opp(2), own(1)]} drop={{ side: 0, from: 1 }} />);
    expect(out).toContain('class="mx-goal them"');
    expect(out).toContain(`--mx-ink:${GOAL_INK.them}`);
    expect(GOAL_INK.them).toBe('var(--res-loss)');
    expect(out).toContain('opp-crest');
    expect(out).toContain('They score, 71 minutes');
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    expect(tokens).toMatch(/--res-loss: #e79a9a/);
  });

  it('the painting is a backdrop under the dark, and a goal with no painting is still the sequence', () => {
    const withArt = renderToStaticMarkup(<GoalDark {...base} art={{ id: 'fb-m-home-goal', backdrop: false }} />);
    expect(withArt).toContain('data-art="fb-m-home-goal"');
    expect(withArt.indexOf('mx-gpaint')).toBeLessThan(withArt.indexOf('mx-gdark'));
    const none = renderToStaticMarkup(<GoalDark {...base} />);
    expect(none).not.toContain('mp-back');
    expect(none).toContain('mx-gdark');
  });
});

describe('The score bug in the corner (5b)', () => {
  it('shows the new score once the goal lands: the new digit is in the bug and the label reads the new score', () => {
    const out = renderToStaticMarkup(<CornerBug sides={[opp(1), own(2)]} minute={71} drop={{ side: 1, from: 1 }} />);
    expect(out).toContain('aria-label="Harbour Town 1, Brabo 2, 71 minutes"');
    expect(out).toContain('<i class="mx-new">2</i>');
    expect(out).toContain('<i class="mx-old" aria-hidden="true">1</i>');
    // The scorer's side is the one that drops; the other digit is plain.
    expect(out).toMatch(/<b class="mx-n fig">1<\/b>/);
  });

  it('in the goal sequence the bug is never the old score: the drop is the only place the old digit is', () => {
    const out = renderToStaticMarkup(<GoalDark {...base} />);
    expect(out).toContain('aria-label="Harbour Town 1, Brabo 2, 71 minutes"');
    expect(out).not.toContain('0–0');
  });

  it('a bug with no goal has plain digits and no drop', () => {
    const out = renderToStaticMarkup(<CornerBug sides={[own(0), opp(0)]} minute={12} />);
    expect(out).not.toContain('mx-dropn');
    expect(out).toContain('12′');
  });

  it('the digit drops at the beat, heavily, and the page feels it', () => {
    const css = readFileSync('src/styles/match-art.css', 'utf8');
    expect(css).toMatch(/\.mx-n\.mx-dropn \.mx-new \{[^}]*mx-drop[^}]*var\(--g-beat/);
    expect(css).toMatch(/@keyframes mx-drop \{ from \{[^}]*scale\(1\.6\)/);
    expect(css).toMatch(/\.mx-goal \{[^}]*mx-beat[^}]*var\(--g-beat/);
  });
});
