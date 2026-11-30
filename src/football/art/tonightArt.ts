// Which painting Tonight shows, decided in one place (Phase 2, Claude's calls 1-4).
import { ART } from '../../art/manifest';
import type { Comp } from '../types';

/** Board 7's order: each painting adds the next building. */
export const CHAIN = ['river-end', 'crane-stand', 'dock-end', 'floodlights', 'roof'] as const;
const TOURNAMENT: readonly Comp[] = ['worldcup', 'continental', 'clubworld'];
const FINAL = /(^|, )Final$|Playoff final/;

const has = (id: string): string | undefined => (id in ART ? id : undefined);

/** 1 plus the buildings built in order from the start; a gap stops the count. */
export function homeStage(done: readonly string[]): 1 | 2 | 3 | 4 | 5 | 6 {
  let n = 0;
  while (n < CHAIN.length && done.includes(CHAIN[n])) n++;
  return (n + 1) as 1 | 2 | 3 | 4 | 5 | 6;
}

/** Rings closed today: 0-1 dark, 2-3 half, 4 full. */
export function wakeLevel(closed: number): 0 | 2 | 4 {
  return closed >= 4 ? 4 : closed >= 2 ? 2 : 0;
}

export function tonightArt(o: { home: boolean; moved: boolean; done: readonly string[]; oppId: string; comp: Comp; round?: string; derby: boolean; closed: number }): string | undefined {
  // Tournaments, finals and away grounds are not Brabo's ground: they show whether or not Brabo has moved.
  if (TOURNAMENT.includes(o.comp)) return has('fb-night-tournament');
  if (o.round && FINAL.test(o.round)) return has('fb-night-final');
  const level = wakeLevel(o.closed);
  if (!o.home) return has(`fb-ground-${o.oppId}-${({ 0: 'dark', 2: 'half', 4: 'full' } as const)[level]}`);
  if (!o.moved) return undefined;
  const stage = homeStage(o.done);
  if (stage === 6) {
    if (o.derby) return has('fb-night-derby');
    if (o.comp === 'bigcup' || o.comp === 'tiercup') return has('fb-night-cup');
  }
  return has(`fb-home-s${stage}-r${level}`);
}

/** A home night at Kaai 42 with a real opponent: the hero is a Kaai painting, not a tournament one, and the ad boards show. */
export function atKaai(o: { home: boolean; moved: boolean; comp: Comp; opp?: string }): boolean {
  return o.home && o.moved && Boolean(o.opp) && !TOURNAMENT.includes(o.comp);
}

export const crestArtId = (clubId: string): string | undefined => has(`fb-crest-${clubId}`);
export const openArtId = (id: string): string | undefined => has(`fb-open-${id}`);

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
export function logoArtId(brand: string): string | undefined {
  const s = slug(brand);
  return has(`fb-logo-real-${s}`) ?? has(`fb-logo-made-${s}`);
}

/**
 * Board 9's three: the founding home shirt (FIRST_KITS A1, slot home), purple river wave (T3) and black
 * pinstripes (H3). The catalogue's A1 is a different kit (away, Orange pinstripes), so the slot decides.
 */
const KITS: Record<string, { slot: string; name: string }> = {
  A1: { slot: 'home', name: 'home' }, T3: { slot: 'third', name: 'purple' }, H3: { slot: 'home', name: 'pinstripe' },
};
export const kitArtId = (kit: { id: string; slot?: 'home' | 'away' | 'third' }, view: 'studio' | 'quay'): string | undefined => {
  const k = KITS[kit.id.toUpperCase()];
  return k && kit.slot === k.slot ? has(`fb-kit-${k.name}-${view}`) : undefined;
};

/** The three wake paintings of the ground tonight is played on: this stage at home, the opponent's ground away. */
export function wakeArtIds(o: { home: boolean; moved: boolean; done: readonly string[]; oppId: string }): string[] {
  // Like tonightArt, `moved` gates only the home ground: an opponent's ground is warmed either way.
  if (o.home && !o.moved) return [];
  const ids = o.home
    ? [0, 2, 4].map((r) => `fb-home-s${homeStage(o.done)}-r${r}`)
    : (['dark', 'half', 'full'] as const).map((w) => `fb-ground-${o.oppId}-${w}`);
  return ids.filter((id) => has(id));
}
