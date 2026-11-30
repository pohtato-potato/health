import { ART } from '../../art/manifest';
import type { PartOfDay } from '../../domain/dates';
import type { RegionId } from '../../ui/light';

/** The painted plate for a region and hour, or null when the manifest has none. Dawn and dusk wear the day plate under a wash. */
export function plateFor(region: RegionId, part: PartOfDay): { id: string; wash?: 'dawn' | 'dusk' } | null {
  const id = `walk-${region}-${part === 'night' ? 'night' : 'day'}`;
  if (!Object.prototype.hasOwnProperty.call(ART, id)) return null;
  return part === 'dawn' || part === 'dusk' ? { id, wash: part } : { id };
}

/** Board 3's dawn and dusk washes: vertical gradient stops. */
export const WASH = {
  dawn: { stops: [['0', '#a070b8'], ['.62', '#ffc8b0'], ['1', '#8070a8']], blend: 'overlay' },
  dusk: { stops: [['0', '#6a5aa8'], ['.58', '#ffb070'], ['1', '#8a5068']], blend: 'multiply' },
} as const;

/**
 * Landmark fill on each plate, so the landmark reads as silhouette. Sampled once with Pillow from public/art/walk/*.webp:
 * median colour of the band at 52-60% of the height, across the middle 60% of the width, then mixed 30% toward #0e0a1c.
 */
export const PLATE_INK: Record<RegionId, { day: string; night: string }> = {
  plains: { day: '#91929b', night: '#1b1c47' },
  desert: { day: '#7790ae', night: '#161434' },
  ravines: { day: '#7b8ca2', night: '#1d173e' },
  deccan: { day: '#5e86b0', night: '#181440' },
  ghats: { day: '#426874', night: '#121e3e' },
  coast: { day: '#4c82b6', night: '#131448' },
  east: { day: '#7696b3', night: '#1c1d42' },
  northeast: { day: '#507c95', night: '#1b264c' },
  himalaya: { day: '#456099', night: '#1b244a' },
};
