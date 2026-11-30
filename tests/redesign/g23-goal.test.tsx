import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GoalScene, goalKind } from '../../src/screens/football/match/Takeover';
import { GoalRecipe, RECIPE_INKS } from '../../src/screens/football/match/GoalRecipe';

const base = { minute: 72, fixture: 'Brabo v Harbour Town', pct: 68, score: { home: 'Brabo', away: 'Harbour Town', n: [2, 1] as [number, number] }, facts: ['Tap-in', 'Power unit', 'In front'], onOn: () => {} };

describe('Goal scenes (g23-tap, g23-scr, g23-run, t17-bloom)', () => {
  it('the chance kind picks the scene; a third goal by one player is the hat-trick', () => {
    expect(goalKind({ type: 'Tap-in' }, 1)).toBe('tap');
    expect(goalKind({ type: 'Set piece' }, 2)).toBe('tap');
    expect(goalKind({ type: 'Long shot' }, 1)).toBe('scr');
    expect(goalKind({ type: 'Counter-attack' }, 2)).toBe('run');
    expect(goalKind({ type: 'Counter-attack' }, 3)).toBe('hat');
  });

  it('the tap-in shows the scorer card, the chance and the score, with no radar', () => {
    const out = renderToStaticMarkup(<GoalScene {...base} kind="tap" scorer="Test Striker" line="Test Striker is first to it. 72′."><i className="card-x" /></GoalScene>);
    expect(out).toContain('class="gs-card"');
    expect(out).toContain('card-x');
    expect(out).toContain('<b>68%</b><span>to score. Test Striker did.</span>');
    expect(out).toContain('aria-label="Brabo 2, Harbour Town 1"');
    expect(out).toContain('Test Striker is first to it. 72′.');
    expect(out).toContain('Test Striker leans in and pokes the ball into the net');
    expect(out).not.toMatch(/radar|ms-stadium|md-stadium/);
  });

  it('the screamer and the breakaway draw their own scene; the ghost cards are hidden from screen readers', () => {
    const scr = renderToStaticMarkup(<GoalScene {...base} kind="scr" pct={14} />);
    expect(scr).toContain('Screamer');
    expect(scr).toContain('gs-shard');
    expect(scr).toContain('arcs into the top corner');
    const run = renderToStaticMarkup(<GoalScene {...base} kind="run" pct={23} />);
    expect(run).toContain('Gone');
    expect(run.match(/class="gs-ghost" aria-hidden="true"/g)).toHaveLength(2);
  });

  it('the hat-trick orbits the three minutes and has no odds', () => {
    const out = renderToStaticMarkup(<GoalScene {...base} kind="hat" scorer="Test Striker" minutes={[17, 72, 87]} />);
    expect(out).toContain('Hat-trick');
    expect(out).toContain('three goals: 17′, 72′, 87′');
    expect(out).not.toContain('ws-odds');
  });

  it('renders with no scorer, line or facts', () => {
    const out = renderToStaticMarkup(<GoalScene {...base} kind="tap" facts={[]} />);
    expect(out).toContain('<span>to score.</span>');
    expect(out).toContain('Your player leans in');
    expect(out).not.toContain('ws-facts');
    expect(out).toContain('Carry on');
  });
});

describe('The goal recipe (boards 10 and 14)', () => {
  const art = { id: 'fb-m-home-goal', backdrop: false };
  const r = { art, minute: 34, names: ['BRA', 'HAR'] as [string, string], from: [1, 1] as [number, number], to: [2, 1] as [number, number] };

  it('our goal: the painting, the word letter by letter, the sweep, the turning digit and the confetti canvas', () => {
    const out = renderToStaticMarkup(<GoalRecipe {...r} line="Test Striker, low into the corner." />);
    expect(out).toContain('fb-m-home-goal');
    for (const ch of ['G', 'O', 'A', 'L']) expect(out).toContain(`>${ch}</span>`);
    expect(out).toContain('--i:3');
    expect(out).toContain('gr-sweep');
    expect(out).toContain('<canvas');
    expect(out).toContain('<i>1</i><i>2</i>');
    expect(out).toContain('Test Striker, low into the corner.');
    expect(out).toContain(RECIPE_INKS.us);
    expect(out).not.toContain('LATE WINNER');
  });

  it('their goal is rose and has no confetti; the second digit turns', () => {
    const out = renderToStaticMarkup(<GoalRecipe {...r} theirs from={[1, 1]} to={[1, 2]} />);
    expect(out).toContain('grec them');
    expect(out).toContain(RECIPE_INKS.them);
    expect(out).toContain('>T</span>');
    expect(out).not.toContain('<canvas');
    expect(out).toContain('<i>1</i><i>2</i>');
  });

  it('away: the chip reads home-first and the scorer\'s digit still turns', () => {
    const us = renderToStaticMarkup(<GoalRecipe {...r} away from={[0, 0]} to={[1, 0]} />);
    expect(us.indexOf('>HAR<')).toBeLessThan(us.indexOf('>BRA<'));
    expect(us).toContain('<span class="gr-d "><i>0</i></span><span class="gr-d turns"><i>0</i><i>1</i></span>');
    const them = renderToStaticMarkup(<GoalRecipe {...r} away theirs from={[0, 0]} to={[0, 1]} />);
    expect(them).toContain('<span class="gr-d turns"><i>0</i><i>1</i></span><span class="gr-d "><i>0</i></span>');
  });

  it('a late winner opens with the pink beat and still plays the recipe after it', () => {
    const out = renderToStaticMarkup(<GoalRecipe {...r} late minute={90} />);
    expect(out).toContain('LATE WINNER');
    expect(out).toContain('--t0:1.7s');
    expect(out).toContain('gr-kin');
  });

  it('a dimmed backdrop painting is marked so the drawing stays readable', () => {
    expect(renderToStaticMarkup(<GoalRecipe {...r} art={{ id: 'fb-home-s2-r4', backdrop: true }} />)).toContain('grec us dimmed');
  });

  it('a moment page carries the painting behind its words, and the scorer scene is still there', () => {
    const out = renderToStaticMarkup(<GoalScene {...base} kind="tap" scorer="Test Striker" back={<i className="back-x" />}><i className="card-x" /></GoalScene>);
    expect(out).toMatch(/role="alert"><i class="back-x"/);
    expect(out).toContain('class="gs-card"');
  });

  it('the page rules never take the recipe root out of fixed, and the takeover backdrop wins by specificity', () => {
    const css = readFileSync('src/styles/goal-recipe.css', 'utf8');
    expect(css).toMatch(/\.lt-goal > :not\(\.mp-back\):not\(\.fb-field\):not\(\.grec\)/);
    expect(css).toContain('.fb-takeover > .mp-back.mp-back {');
  });
});
