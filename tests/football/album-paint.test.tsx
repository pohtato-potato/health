import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ALBUM_CARDS } from '../../src/football/content/album';
import { albumPainting, cardBack } from '../../src/football/art/cardArt';
import { emptyUser } from '../../src/football/tree/types';
import { AlbumCardFace, PackHaul, albumView } from '../../src/screens/football/tree/PackScreens';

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
  it('a card not found yet has a back painting to show', () => {
    expect(cardBack(legend.id)).toBeTruthy();
  });
  it('the haul fan shows paintings for painted cards', () => {
    const items = painted.slice(0, 3).map((c) => ({ kind: 'album', id: c.id }));
    const user = { ...emptyUser(), opened: [{ id: 'p1', on: '2026-03-01', items }] } as never;
    const out = html(<PackHaul user={user} />);
    expect(out.match(/<img/g)).toHaveLength(3);
    expect(out).toContain('cp-pt');
  });
});
