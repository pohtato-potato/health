import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WORLD_CLUBS } from '../../src/football/data/world';
import type { ChatLine, Speaker } from '../../src/football/story4/types';
import { ChatView } from '../../src/screens/football/story/Chat';

const club = WORLD_CLUBS[5];
const sp = (name: string, o: Partial<Speaker> = {}): Speaker => ({ role: 'habit', name, ...o });
const line = (id: string, date: string, speaker: Speaker, text = `Line ${id}.`): ChatLine => ({ id, date, season: 1, speaker, text, lineId: id, spoils: null, thread: id });
const none: ReadonlySet<string> = new Set();
const view = (lines: ChatLine[], extra: Partial<Parameters<typeof ChatView>[0]> = {}) => html(<ChatView lines={lines} arrived={none} {...extra} />);

describe('the dressing room page', () => {
  it('puts the newest day on the painting and earlier days below, nothing lost', () => {
    const out = view([line('b', '2026-12-05', sp('Waist')), line('a', '2026-12-04', sp('Steps'))]);
    expect(out).toContain('fb-room-dressing');
    expect(out.indexOf('Line b.')).toBeLessThan(out.indexOf('Line a.'));
    expect(out.indexOf('Sat 5 Dec')).toBeLessThan(out.indexOf('Fri 4 Dec'));
  });
  it('shows six lines at most on the painting and the rest of that day below', () => {
    const day = Array.from({ length: 8 }, (_, i) => line(`n${i}`, '2026-12-05', sp(`Habit ${i}`)));
    const out = view(day);
    const stage = out.slice(0, out.indexOf('b12-rm-before'));
    expect((stage.match(/class="b12-rm-m /g) ?? []).length).toBe(6);
    expect(out).toContain('Line n0.');
    expect(out.indexOf('b12-rm-before')).toBeLessThan(out.indexOf('Line n0.'));
  });
  it('colours each name, each plate\'s border and shirt with its speaker\'s colour, two speakers never alike', () => {
    const out = view([line('a', '2026-12-05', sp('Waist')), line('b', '2026-12-05', sp('Steps')), line('c', '2026-12-05', sp('Waist'))]);
    const colours = [...out.matchAll(/class="b12-rm-m [^"]*" style="--c:(#[0-9a-f]{6})/g)].map((m) => m[1]);
    expect(colours).toHaveLength(3);
    expect(colours[0]).toBe(colours[2]);
    expect(colours[0]).not.toBe(colours[1]);
    expect(out).toContain(`fill="${colours[0]}"`);
  });
  it('alternates the sides', () => {
    const out = view([line('a', '2026-12-05', sp('A')), line('b', '2026-12-05', sp('B')), line('c', '2026-12-05', sp('C'))]);
    expect([...out.matchAll(/class="b12-rm-m b12-rm-([lr])/g)].map((m) => m[1])).toEqual(['l', 'r', 'l']);
  });
  it('brings lines in once, 60 ms apart, and not again once they have come in', () => {
    const lines = [line('a', '2026-12-05', sp('A')), line('b', '2026-12-05', sp('B')), line('c', '2026-12-05', sp('C'))];
    const first = view(lines);
    expect(first.match(/b12-rise/g)).toHaveLength(3);
    expect(first).toContain('animation-delay:0ms');
    expect(first).toContain('animation-delay:60ms');
    expect(first).toContain('animation-delay:120ms');
    const again = view(lines, { arrived: new Set(['a', 'b', 'c']) });
    expect(again).not.toContain('b12-rise');
    const some = view(lines, { arrived: new Set(['a']) });
    expect(some.match(/b12-rise/g)).toHaveLength(2);
    expect(some).toContain('animation-delay:0ms');
  });
  it('gives a rostered habit his number, a staff speaker the Brabo crest and no shirt, and another speaker a shirt with none', () => {
    const lines = [
      line('a', '2026-12-05', sp('Waist', { ref: 'p:a' })),
      line('b', '2026-12-05', sp('Mira', { role: 'staff', ref: 'mira', club: 'head scout' })),
      line('c', '2026-12-05', sp('Pip', { role: 'former', club: 'Mechelen' })),
    ];
    const out = view(lines, { numbers: new Map([['p:a', 7]]) });
    const [a, b, c] = out.split('<li ').slice(1);
    expect(a).toMatch(/<text[^>]*>7<\/text>/);
    expect(b).not.toContain('<svg class="b12-shirt"');
    expect(b).toContain('b12-plate');
    expect(c).toContain('<svg class="b12-shirt"');
    expect(c).not.toMatch(/<text/);
    expect(out).toContain('Mira (head scout)');
    expect(out).toContain('Pip (Mechelen)');
  });
  it('links only its own speaker, and club names that match exactly', () => {
    const lines = [line('a', '2026-12-05', sp('Waist', { ref: 'p:a' }), `${club.name} won it, and Steps said so.`),
      line('b', '2026-12-05', sp('Steps', { ref: 'p:zz' }))];
    const out = view(lines, { numbers: new Map([['p:a', 7]]) });
    expect(out).toContain(`href="#/football/club-page?id=${encodeURIComponent(club.id)}"`);
    expect(out).toContain('href="#/football/player?id=p%3Aa"');
    expect(out).not.toContain('p%3Azz');
    expect(out).not.toMatch(/<a[^>]*>Steps<\/a>/);
  });
  it('has a plain-spoken empty state on the same painting, and puts no link inside a link', () => {
    const empty = view([]);
    expect(empty).toContain('Quiet in the dressing room.');
    expect(empty).toContain('fb-room-dressing');
    const out = view([line('a', '2026-12-05', sp('Waist', { ref: 'p:a' }), `${club.name} won.`)], { numbers: new Map([['p:a', 7]]) });
    expect(out).not.toMatch(/<a[^>]*>[^<]*<a/);
  });
});
