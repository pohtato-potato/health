import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { saveWorld } from '../../src/football/store/play';
import { loadWorldPerson, WdPersonView } from '../../src/screens/football/world/WdPerson';
import { worldWithPeople } from './fixture3a';
import { hrefFor, linkText, splitText } from '../../src/football/look/linkText';
import { NameLink } from '../../src/screens/football/b12/NameLink';

const person = (id: string, name: string) => ({ kind: 'person' as const, id, name });
const club = (id: string, name: string) => ({ kind: 'club' as const, id, name });
const render = (text: string, subjects: Parameters<typeof linkText>[1]) => html(<p>{linkText(text, subjects)}</p>);

describe('hrefFor', () => {
  it('builds each page address and encodes ids', () => {
    expect(hrefFor({ kind: 'club', id: 'ars' })).toBe('#/football/club-page?id=ars');
    expect(hrefFor({ kind: 'person', id: 'p:ars:2' })).toBe('#/football/world/person?id=p%3Aars%3A2');
    expect(hrefFor({ kind: 'habit', id: 'h 1&x' })).toBe('#/football/player?id=h%201%26x');
  });
  it("turns 'brabo' into the own club id", () => {
    expect(hrefFor({ kind: 'club', id: 'brabo' })).toBe('#/football/club-page?id=bra');
    expect(hrefFor({ kind: 'club', id: 'bra' })).toBe('#/football/club-page?id=bra');
  });
});

describe('NameLink', () => {
  it('is one plain anchor in the text colour, underlined', () => {
    const out = html(<NameLink kind="club" id="ars">Northgate</NameLink>);
    expect(out).toContain('<a ');
    expect(out).toContain('href="#/football/club-page?id=ars"');
    expect(out).toContain('class="b12-link"');
    expect(out).toContain('color:inherit');
    expect(out).toContain('text-decoration:underline');
    expect(out.match(/<a /g)).toHaveLength(1);
    expect(out).not.toContain('<button');
  });
  it('takes an extra class', () => {
    expect(html(<NameLink kind="person" id="x" className="big">X</NameLink>)).toContain('class="b12-link big"');
  });
});

describe('linkText', () => {
  it('links the longest name first, so a short name inside a long one is not linked twice', () => {
    const out = render('Northgate United won', [club('a', 'Northgate'), club('b', 'Northgate United')]);
    expect(out).toContain('>Northgate United</a>');
    expect(out.match(/<a /g)).toHaveLength(1);
    expect(out).toContain('id=b');
  });
  it('matches whole words only', () => {
    expect(render('Marcus and Marcusson', [person('1', 'Marcus')]).match(/<a /g)).toHaveLength(1);
    expect(render('Marcusson only', [person('1', 'Marcus')])).not.toContain('<a ');
    expect(render('Ann-Marie', [person('1', 'Ann')])).toContain('<a ');
  });
  it('links only each subject\'s first match', () => {
    const out = render('Ray met Ray', [person('1', 'Ray')]);
    expect(out.match(/<a /g)).toHaveLength(1);
    expect(out).toBe('<p><a class="b12-link" href="#/football/world/person?id=1" style="color:inherit;text-decoration:underline">Ray</a> met Ray</p>');
  });
  it('takes a later match when the first lies inside a longer one', () => {
    const out = splitText('Ray Hill, then Ray', [person('1', 'Ray'), person('2', 'Ray Hill')]);
    expect(out.map((p) => [p.text, p.subject?.id])).toEqual([['Ray Hill', '2'], [', then ', undefined], ['Ray', '1']]);
  });
  it('handles accents, hyphens and apostrophes', () => {
    const subs = [person('1', 'Zoë Müller'), club('2', 'Saint-Étienne'), person('3', "Dara O'Neil"), person('4', 'Łukasz')];
    const out = splitText("Zoë Müller beat Saint-Étienne's keeper; Dara O'Neil and Łukasz.", subs);
    expect(out.filter((p) => p.subject).map((p) => p.text)).toEqual(['Zoë Müller', 'Saint-Étienne', "Dara O'Neil", 'Łukasz']);
  });
  it('treats punctuation in a name as text, not as a pattern', () => {
    expect(render('a.b and axb', [person('1', 'a.b')]).match(/<a /g)).toHaveLength(1);
    expect(splitText('axb', [person('1', 'a.b')])).toEqual([{ text: 'axb' }]);
  });
  it('leaves text with no subjects, or empty names, as one plain string', () => {
    expect(linkText('Nothing here', [])).toEqual(['Nothing here']);
    expect(linkText('Nothing here', [person('1', '')])).toEqual(['Nothing here']);
    expect(linkText('', [person('1', 'Ray')])).toEqual([]);
  });
  it('never nests an anchor', () => {
    const out = render('Northgate United beat Northgate Town', [club('a', 'Northgate'), club('b', 'Northgate United'), club('c', 'Northgate Town')]);
    expect(out).not.toMatch(/<a [^>]*>[^<]*<a /);
  });
});

describe('the person page', () => {
  it('opens for a manager and for a sacked person, as a plain page', async () => {
    const date = '2030-03-10';
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const manager = [...w.people.values()].find((p) => p.kind === 'manager')!;
    const sacked = { ...manager, id: 'ex-boss', name: 'Linden Gray', kind: 'free' as const, clubId: null, sackedSeason: w.season.id };
    await db.fbPeople.put(sacked);
    for (const p of [manager, sacked]) {
      const data = await loadWorldPerson(p.id);
      expect(data).not.toBeNull();
      const out = html(<WdPersonView data={data!} />);
      expect(out).toContain(p.name);
      expect(out).toContain('Clubs');
    }
    expect(await loadWorldPerson('nobody')).toBeNull();
  });
});
