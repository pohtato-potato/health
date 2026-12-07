/** Portraits are looked up by a person's slug: lower-case ASCII with hyphens. */

const FOLD: Record<string, string> = { 'ø': 'o', 'ł': 'l', 'đ': 'd', 'ı': 'i', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ð': 'd', 'þ': 'th' };

export function slugOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/[øłđıßæœðþ]/g, (c) => FOLD[c])
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The art manifest id of a person's painting (it may not exist: ask `Painting`). */
export const portraitId = (nameOrSlug: string): string => `fb-portrait-${slugOf(nameOrSlug)}`;
