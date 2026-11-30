import type { RegionId } from '../ui/light';
import { hash } from './people';

/** Paintings of the road people, by region; plains and east share theirs with a city and a station. */
const BY_REGION: Record<RegionId, readonly string[]> = {
  plains: ['walk-person-plains', 'walk-person-plains2', 'walk-person-city'],
  east: ['walk-person-east', 'walk-person-rail'],
  desert: ['walk-person-desert'],
  ravines: ['walk-person-ravines'],
  deccan: ['walk-person-deccan'],
  ghats: ['walk-person-ghats'],
  coast: ['walk-person-coast'],
  northeast: ['walk-person-northeast'],
  himalaya: ['walk-person-himalaya'],
};

/** The painting for a traveller: their region's own, or a stable pick by name where the region has several. */
export function personArt(t: { name: string; region: RegionId }): string {
  const pool = BY_REGION[t.region];
  return pool[Math.floor(hash(t.name) * pool.length) % pool.length];
}
