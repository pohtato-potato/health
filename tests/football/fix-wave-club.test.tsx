import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/db';
import { hrefFor } from '../../src/football/look/linkText';
import * as league from '../../src/football/store/league';
import { saveWorld } from '../../src/football/store/play';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { worldWithPeople } from './fixture3a';

const date = '2030-03-10';

describe('a person opened from a club page goes back to that club', () => {
  it('hrefFor adds the club the person was opened from', () => {
    expect(hrefFor({ kind: 'person', id: 'p:a', club: 'ars' })).toBe('#/football/world/person?id=p%3Aa&club=ars');
    expect(hrefFor({ kind: 'person', id: 'p:a' })).toBe('#/football/world/person?id=p%3Aa');
  });
  it('every person link on the page, cards and manager included, carries &club=', async () => {
    const w = await worldWithPeople(date);
    await saveWorld(w, (await db.fbSave.get('save'))!, () => true);
    const club = [...w.people.values()].find((p) => p.kind === 'manager' && p.clubId && p.clubId !== 'brabo')!.clubId!;
    const out = html(<ClubPageView d={(await league.loadClubPage(club))!} />);
    const links = [...out.matchAll(/href="(#\/football\/world\/person\?[^"]+)"/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(5);
    for (const l of links) expect(l).toContain(`&amp;club=${encodeURIComponent(club)}`.replace('&amp;', '&amp;'));
  });
});
