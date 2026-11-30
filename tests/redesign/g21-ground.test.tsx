import '../football/helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BUNDLES } from '../../src/football/ground';
import { BuiltList, GroundHead, GroundView, Quarter } from '../../src/screens/football/club/Ground';
import { Kaai } from '../../src/screens/football/club/Kaai';

vi.mock('../../src/screens/football/tree/model', async (orig) => ({ ...(await orig<object>()), useModel: () => mockModel }));
vi.mock('../../src/screens/football/tree/TreeScreens', async (orig) => ({ ...(await orig<object>()), ProjectList: () => null }));
let mockModel: unknown;
const stand = BUNDLES.find((b) => b.id === 'kaai-stand')!;

describe('g21 The ground at night', () => {
  it('the head: what is left on the stand, and the built share as text', () => {
    const out = html(<GroundHead focus={stand} st={{ id: 'kaai-stand', progress: { steps: 27, training: 12 } }} built={3} />);
    expect(out).toContain('>3</b>');
    expect(out).toContain('to go on the Kaai Stand');
    expect(out).toContain('Steps 27 of 30');
    expect(out).toContain('Training 12 of 12');
    expect(out).toContain('Kaai Stand · 39 of 42');
    expect(out).toContain('3 built');
  });
  it('with the stand up, the head counts what is built', () => {
    const out = html(<GroundHead built={5} />);
    expect(out).toContain('>5</b>');
    expect(out).toContain('built on the quay');
  });
  it('the stand rises inside its dashed outline to its share', () => {
    const out = html(<Kaai tier={6} done={[]} site share={0.9} />);
    expect(out).toContain('class="kc-rise"');
    expect(out).toContain('--share:0.9');
  });
  it('the built list is numbered, each with what it does', () => {
    const out = html(<BuiltList built={[stand]} shut={() => false} />);
    expect(out).toContain('<ol class="bl21">');
    expect(out).toContain('<b>1</b>');
    expect(out).toContain(stand.effect.slice(0, 20));
  });
  it('the quarter: base painting, no places built means no reveal masks, pins numbered in PLACES order', () => {
    const out = html(<Quarter done={[]} states={new Map()} />);
    expect(out).toContain('fb-quarter-base');
    expect(out).not.toContain('radial-gradient');
    expect(out).toContain('fb-qpaint');
    expect(out).toContain('left:49%;top:44%'); // Kaai 42, pin 1
    expect(out).toContain('left:50%;top:15%'); // museum, pin 6
    expect(out).toContain('left:85%;top:72%'); // ferry, last in PLACES
    const pins = [...out.matchAll(/class="fb-qpin[^"]*" style="left:(\d+)%;top:(\d+)%">(\d)</g)].map((m) => `${m[1]},${m[2]},${m[3]}`);
    expect(pins).toEqual(['49,44,1', '23,13,2', '76,14,3', '15,40,4', '85,41,5', '50,15,6', '85,72,7']);
    expect((out.match(/class="fb-qpin/g) ?? []).length).toBe(7);
  });
  it('the quarter: a built place is revealed from the built painting by a soft radial mask', () => {
    const kaai = BUNDLES.find((b) => b.place === 'kaai')!;
    const out = html(<Quarter done={[kaai.id]} states={new Map()} />);
    expect(out).toContain('fb-quarter-built');
    expect(out).toContain('radial-gradient(ellipse 17% 25.5% at 49% 44%');
    expect(out).toContain('fb-qpin on');
    expect((out.match(/radial-gradient/g) ?? []).length).toBe(2); // one layer, written for -webkit-mask-image and mask-image
  });
  it('the ground page shows the quarter after the move to Kaai 42, not before', () => {
    const club = (moved: boolean) => ({ save: { moved, budget: 0 }, tier: 6, members: [], bench: [], matches: [], bundles: [] }) as never;
    expect(html(<GroundView c={club(true)} />)).toContain('aria-label="The Kaai quarter"');
    expect(html(<GroundView c={club(false)} />)).not.toContain('aria-label="The Kaai quarter"');
  });
  it('the tree branch still shows the quarter after the move', () => {
    mockModel = { projectsOpen: [], states: new Map(), built: [], sealed: undefined };
    const club = { save: { moved: true, budget: 0 }, tier: 6, members: [], bench: [], matches: [], bundles: [] } as never;
    let out = '';
    try { out = html(<GroundView c={club} />); } finally { mockModel = undefined; }
    expect(out).toContain('aria-label="The Kaai quarter"');
  });
});
