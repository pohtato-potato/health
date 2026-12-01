import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALBUM, ALBUM_CARDS } from '../../src/football/content/album';
import { albumPainting } from '../../src/football/art/cardArt';
import { emptyUser } from '../../src/football/tree/types';
import { AlbumCardFace, AlbumSetCards, Item, PackHaul, albumView } from '../../src/screens/football/tree/PackScreens';

const painted = ALBUM_CARDS.filter((c) => albumPainting(c.id));
const legend = painted.find((c) => c.rarity === 'legend') ?? painted[0];
const bronze = ALBUM_CARDS.find((c) => c.rarity === 'bronze' && !albumPainting(c.id))!;

describe('painted album cards', () => {
  it('a painted card shows its painting in its tier frame, with the pill and title at viewer size, and no number', () => {
    const out = html(<AlbumCardFace card={legend} fill />);
    expect(out).toContain('<img');
    expect(out).toContain(`cp-t-${legend.rarity}`);
    expect(out).toContain('cp-tr');
    expect(out).toContain('cp-nm');
    expect(out).not.toContain('cp-num');
    expect(out).not.toContain('style=');
  });
  it('small faces drop the pill and the title band', () => {
    const out = html(<AlbumCardFace card={legend} size={72} />);
    expect(out).toContain('cp-paint');
    expect(out).not.toContain('cp-tr');
    expect(out).not.toContain('cp-nm');
  });
  it('an unpainted card keeps the glass card', () => {
    const out = html(<AlbumCardFace card={bronze} size={72} />);
    expect(out).toContain('cv-glass');
    expect(out).not.toContain('cp-paint');
    expect(html(<>{albumView(bronze, 'Set').face}</>)).toContain('cv-glass');
    expect(html(<>{albumView(legend, 'Set').face}</>)).toContain('cp-paint');
  });
  it('an opened set shows a collected painted card as its painting and a missing card as a painted back', () => {
    const set = ALBUM.find((x) => x.cards.some((c) => c.id === legend.id))!;
    const miss = set.cards.find((c) => c.id !== legend.id)!;
    const out = html(<AlbumSetCards set={set} have={new Set([legend.id])} />);
    expect(out).toContain(`cp-t-${legend.rarity}`);
    expect(out).toContain('cp-alb-back');
    expect(out).toContain('Not found yet');
    expect(out).toContain(legend.title);
    expect(out).not.toContain(miss.title);
    expect(out.match(/<img/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('the pack item shows a painted album card as its painting and a bronze one as glass', () => {
    const p = html(<Item it={{ kind: 'album', id: legend.id }} />);
    expect(p).toContain('<img');
    expect(p).toContain(`cp-t-${legend.rarity}`);
    expect(p).toContain(legend.title);
    const g = html(<Item it={{ kind: 'album', id: bronze.id }} />);
    expect(g).toContain('cv-glass');
    expect(g).not.toContain('cp-paint');
  });
  it('the haul fan shows paintings for painted cards', () => {
    const items = painted.slice(0, 3).map((c) => ({ kind: 'album', id: c.id }));
    const user = { ...emptyUser(), opened: [{ id: 'p1', on: '2026-03-01', items }] } as never;
    const out = html(<PackHaul user={user} />);
    expect(out.match(/<img/g)).toHaveLength(3);
    expect(out).toContain('cp-pt');
  });
});
