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
 * median colour of the band at 62-72% of the height (the land, not the sky), across the middle 60% of the width, then
 * mixed toward #0e0a1c (45% for day, 25% for night).
 */
export const PLATE_INK: Record<RegionId, { day: string; night: string }> = {
  plains: { day: '#706961', night: '#1d2646' },
  desert: { day: '#87552d', night: '#302d44' },
  ravines: { day: '#6b4638', night: '#1f1a32' },
  deccan: { day: '#52353b', night: '#1f1b37' },
  ghats: { day: '#3b543e', night: '#14283d' },
  coast: { day: '#22546e', night: '#0d2044' },
  east: { day: '#3e5551', night: '#121e32' },
  northeast: { day: '#344d40', night: '#142436' },
  himalaya: { day: '#223855', night: '#101a36' },
};
