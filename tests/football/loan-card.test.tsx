import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoanCard, loanView } from '../../src/screens/football/world/WorldScreens';
import { LOANS } from '../../src/football/content/loans';
import { loanPainting } from '../../src/football/art/cardArt';
import { LOAN_DAYS } from '../../src/football/globe/loans';

const painted = LOANS.find((l) => loanPainting(l.id))!;
const bare = { ...painted, id: 'no-such-loan' };

describe('painted loan cards', () => {
  it('a painted loan shows its painting and its number in its tier frame, and no pill', () => {
    const out = html(<LoanCard loan={painted} size={150} />);
    expect(out).toContain('<img');
    expect(out).toContain(`cp-t-${painted.tier}`);
    expect(out).toContain(`<b class="cp-num">${painted.drawing.number}</b>`);
    expect(out).not.toContain('cp-lp');
    expect(LOAN_DAYS).toBe(7);
  });
  it('the Loan pill is on the full-screen card only, never on a sized one', () => {
    for (const size of [64, 100, 150, 220]) expect(html(<LoanCard loan={painted} size={size} />), String(size)).not.toContain('cp-lp');
    const full = html(<LoanCard loan={painted} fill />);
    expect(full).toContain(`Loan · ${LOAN_DAYS} days`);
    expect(full).toContain('cp-num');
  });
  it('small cards drop the pill but keep the number', () => {
    const out = html(<LoanCard loan={painted} size={64} />);
    expect(out).toContain('cp-num');
    expect(out).not.toContain('cp-lp');
  });
  it('a loan with no painting keeps the old drawing', () => {
    const out = html(<LoanCard loan={bare} size={72} />);
    expect(out).toContain('<svg');
    expect(out).not.toContain('cp-paint');
    expect(out).not.toContain('<img');
  });
  it('the viewer face has no inline width, so the viewer sizes it, and still shows the number', () => {
    const out = html(<>{loanView(painted).face}</>);
    expect(out).not.toContain('style=');
    expect(out).toContain(`<b class="cp-num">${painted.drawing.number}</b>`);
  });
  it('the loan card has no face element', () => {
    const out = html(<LoanCard loan={painted} size={220} />);
    expect(out).not.toMatch(/face/i);
    expect(out).not.toContain('<svg');
  });
});
