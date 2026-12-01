// The pack walkout's choices, kept pure (Phase 4, plan call 9): which item the walkout is built around, the words
// spelled over the tunnel mouth, and the colour each tier lights it.
import { ALBUM, ALBUM_CARDS } from '../content/album';
import { loanById } from '../globe/loans';
import type { CardTier } from '../players/types';
import type { PackItem } from './types';

const ORDER: CardTier[] = ['bronze', 'silver', 'gold', 'prism', 'icon', 'legend'];

/** An item's tier as the walkout counts it: an album card's rarity; a loan's tier, so an icon loan is an icon.
 *  A boost or research has none. */
export function tierOfItem(it: PackItem): CardTier | undefined {
  if (it.kind === 'album') return ALBUM_CARDS.find((c) => c.id === it.id)?.rarity ?? it.rarity;
  if (it.kind === 'loan') return (it.id ? loanById(it.id)?.tier : undefined) ?? it.rarity;
  return undefined;
}

/** The index of the pack's best item: the rarest album card or loan. A legend beats an icon loan, an icon loan beats a
 *  prism card, and on a tie the first wins. A pack with neither gives 0. */
export function heroOf(items: PackItem[]): number {
  let best = -1, at = 0;
  items.forEach((it, i) => {
    const t = tierOfItem(it);
    const r = t ? ORDER.indexOf(t) : -1;
    if (r > best) { best = r; at = i; }
  });
  return at;
}

/** The words over the tunnel mouth: the set's title ("On loan" for a loan), then the rarity in capitals. */
export function walkWords(it: PackItem): { set: string; rarity: string; tier: CardTier } {
  const tier = tierOfItem(it) ?? 'bronze';
  const rarity = tier.toUpperCase();
  if (it.kind === 'loan') return { set: 'On loan', rarity, tier };
  if (it.kind === 'album') return { set: ALBUM.find((s) => s.cards.some((c) => c.id === it.id))?.title ?? 'Album', rarity, tier };
  return { set: it.kind === 'boost' ? 'Boost' : 'Research', rarity, tier };
}

/** The colour of the mouth and the letters, from the frames' text colours. Prism has no fixed ink: it cycles its hue. */
export const INK: Record<CardTier, string> = {
  bronze: '#e7b07c', silver: '#dfe5ee', gold: '#ffd66b', prism: '', icon: '#ffcf5a', legend: '#ffe3a1',
};
