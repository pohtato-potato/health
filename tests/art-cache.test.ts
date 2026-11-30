import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { warmArt } from '../src/art/warm';
import { paintingUrl } from '../src/ui/Painting';

const original = Object.getOwnPropertyDescriptor(globalThis, 'caches');

function setCaches(value: unknown) {
  Object.defineProperty(globalThis, 'caches', { value, configurable: true, writable: true });
}

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'caches', original);
  else delete (globalThis as { caches?: unknown }).caches;
});

describe('art cache', () => {
  it('config caches art on first use', () => {
    const cfg = readFileSync('vite.config.ts', 'utf8');
    expect(cfg).toContain('runtimeCaching');
    expect(cfg).toContain("cacheName: 'art-v1'");
    expect(cfg).toContain("handler: 'CacheFirst'");
    expect(cfg).toContain('maxEntries: 1200');
    expect(cfg).toContain("'/art/'");
    expect(cfg).toContain('sameOrigin && url.pathname.includes');
    const glob = cfg.match(/globPatterns:\s*\[[^\]]*\]/)?.[0] ?? '';
    expect(glob).not.toBe('');
    expect(glob).not.toContain('webp');
  });

  it('warmArt with no caches resolves 0', async () => {
    setCaches(undefined);
    expect(await warmArt(['walk-plains-day'])).toBe(0);
  });

  it('warmArt skips unknown ids and cached ones', async () => {
    const day = paintingUrl('walk-plains-day')!;
    const night = paintingUrl('walk-plains-night')!;
    const added: string[] = [];
    setCaches({
      open: async () => ({
        match: async (u: string) => (u === day ? new Response('x') : undefined),
        add: async (u: string) => { added.push(u); },
      }),
    });
    const n = await warmArt(['walk-plains-day', 'walk-plains-night', 'nope']);
    expect(added).toEqual([night]);
    expect(n).toBe(1);
  });

  it('warmArt swallows a failed fetch', async () => {
    setCaches({
      open: async () => ({
        match: async () => undefined,
        add: async () => { throw new Error('offline'); },
      }),
    });
    expect(await warmArt(['walk-plains-day'])).toBe(0);
  });
});

describe('walk warm ids', () => {
  it('gives the region pair, plus the next region within 50 km', async () => {
    const { walkWarmIds, nextRegionAhead } = await import('../src/walk/art/plates');
    expect(walkWarmIds('plains')).toEqual(['walk-plains-day', 'walk-plains-night']);
    expect(walkWarmIds('plains', { region: 'desert', km: 30 })).toEqual(['walk-plains-day', 'walk-plains-night', 'walk-desert-day', 'walk-desert-night']);
    expect(walkWarmIds('plains', { region: 'desert', km: 80 })).toEqual(['walk-plains-day', 'walk-plains-night']);
    expect(walkWarmIds('plains', { region: 'plains', km: 10 })).toEqual(['walk-plains-day', 'walk-plains-night']);
    expect(nextRegionAhead(1e9)).toBeUndefined();
    const n = nextRegionAhead(0);
    expect(n?.region).not.toBe('plains');
    expect(n!.km).toBeGreaterThan(0);
  });
});
