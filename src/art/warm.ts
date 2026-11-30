import { paintingUrl } from '../ui/Painting';

export const ART_CACHE = 'art-v1';

/** Fetch and cache paintings ahead of time. Resolves to the count newly cached; never rejects. */
export async function warmArt(ids: readonly string[]): Promise<number> {
  try {
    if (typeof caches === 'undefined' || !caches) return 0;
    const urls = ids.map(paintingUrl).filter((u): u is string => u !== null);
    if (urls.length === 0) return 0;
    const cache = await caches.open(ART_CACHE);
    let added = 0;
    for (const url of urls) {
      try {
        if (await cache.match(url)) continue;
        await cache.add(url);
        added += 1;
      } catch {
        // a failed fetch must not stop the rest
      }
    }
    return added;
  } catch {
    return 0;
  }
}
