import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { FoodJar } from '../../src/screens/FoodBar';

// Invented sample numbers.
const byMeal = { breakfast: 400, lunch: 600, snacks: 200, dinner: 0 };
const jar = () =>
  renderToStaticMarkup(<FoodJar kcal={1200} byMeal={byMeal} aimMin={2000} aimMax={2200} protein={60} proteinAim={120} />);
const layers = (html: string) => [...html.matchAll(/<rect class="tlg-layer" data-meal="(\w+)" data-kcal="(\d+)" x="0" y="[\d.]+" width="120" height="([\d.]+)"/g)];

describe('Food: the jar (h22-food, board 5)', () => {
  it('builds the fill from one layer per logged meal, sized by its calories', () => {
    const l = layers(jar());
    expect(l.map((m) => [m[1], m[2]])).toEqual([['breakfast', '400'], ['lunch', '600'], ['snacks', '200']]);
    // Lunch and snacks sit on a layer below, so their heights are in proportion to their calories.
    expect(Number(l[1][3]) / Number(l[2][3])).toBeCloseTo(3, 1);
  });

  it('draws the aim as a band', () => {
    expect(jar()).toMatch(/<rect class="tlg-aim" x="4" y="[\d.]+" width="108" height="[\d.]+"/);
  });

  it('marks each layer tall enough with its meal’s letter (a thin one is named in the list below)', () => {
    expect([...jar().matchAll(/<text[^>]*>([BLSD])<\/text>/g)].map((m) => m[1])).toEqual(['B', 'L']);
  });

  it('says it all in words for a screen reader', () => {
    expect(jar()).toContain('aria-label="1,200 kcal: breakfast 400, lunch 600, snacks 200, dinner not logged. The aim is 2,000 to 2,200. Protein 60 of 120 g."');
  });

  it('writes no "to the aim" words on the jar', () => {
    expect(jar()).not.toMatch(/to the aim/);
  });

  it('renders with no data: no layers, every meal not logged', () => {
    const html = renderToStaticMarkup(<FoodJar kcal={0} byMeal={{ breakfast: 0, lunch: 0, snacks: 0, dinner: 0 }} aimMin={2000} aimMax={2200} protein={0} proteinAim={120} />);
    expect(html).not.toContain('tlg-layer');
    expect(html).toContain('breakfast not logged, lunch not logged, snacks not logged, dinner not logged');
  });

  it('keeps the fill still once poured: the rise plays once', () => {
    const css = readFileSync('src/sheets/logs.css', 'utf8');
    expect(css).toMatch(/\.tlg-lift \{[^}]*animation: tlg-lift[^;}]*both;/);
    expect(css).not.toMatch(/\.tlg-lift \{[^}]*infinite/);
    expect(css).not.toMatch(/\.tlg-layer[^{]*\{[^}]*animation/);
  });
});
