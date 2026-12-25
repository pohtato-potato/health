import 'fake-indexeddb/auto';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { updateEntry } from '../src/db/actions';
import { db, HealthDB, setDatabase } from '../src/db/db';
import { undoEdit } from '../src/db/edits';
import { swapChoices, swapPatch } from '../src/domain/foods';
import type { Food, FoodEntry } from '../src/domain/types';
import { EntryInner } from '../src/sheets/FoodForms';
import { dayAllowed, DayPick } from '../src/ui/DateChip';

const food = (id: string, name: string, more: Partial<Food> = {}): Food => ({ id, name, unit: 'serving', per: 1, kcal: 300, protein: 12, defaultAmount: 1, createdAt: 0, ...more });
const dal = food('f-dal', 'Test dal');
const rice = food('f-rice', 'Test rice', { unit: 'g', per: 100, kcal: 130, protein: 2.7, defaultAmount: 150 });
const entry = (more: Partial<FoodEntry> = {}): FoodEntry => ({ id: 'e1', date: '2026-10-20', meal: 'lunch', at: 5, eatenAt: 4, kind: 'food', foodId: dal.id, name: dal.name, amount: 1, portion: '1 serving', kcal: 300, protein: 12, ...more });

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`swap-${++n}`));
  await db.open();
});

describe('picking a day', () => {
  it('ignores a day outside the range', () => {
    expect(dayAllowed('2026-10-20', '2026-10-01', '2026-10-20')).toBe(true);
    expect(dayAllowed('2026-10-21', '2026-10-01', '2026-10-20')).toBe(false);
    expect(dayAllowed('2026-09-30', '2026-10-01', '2026-10-20')).toBe(false);
    expect(dayAllowed('2001-01-01', undefined, '2026-10-20')).toBe(true);
    expect(dayAllowed('', undefined, '2026-10-20')).toBe(false);
  });
  it('lays a named date input, with its limits, over what it wraps', () => {
    const html = renderToStaticMarkup(<DayPick value="2026-10-20" min="2026-10-01" max="2026-10-22" onChange={() => {}}>Words</DayPick>);
    expect(html).toContain('Words');
    expect(html).toContain('type="date"');
    expect(html).toContain('min="2026-10-01"');
    expect(html).toContain('max="2026-10-22"');
    expect(html).toContain('aria-label="Pick a day"');
  });
});

describe('the foods offered in place of a wrong one', () => {
  it('leaves out archived foods and the current one, matches by name, stops at six', () => {
    const many = Array.from({ length: 8 }, (_, i) => food(`m${i}`, `Meal ${i}`));
    const all = [...many, dal, rice, food('old', 'Test old', { archived: true })];
    expect(swapChoices(all, '', 'm0').map((f) => f.id)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5', 'm6']);
    expect(swapChoices(all, ' TEST ', dal.id).map((f) => f.id)).toEqual([rice.id]);
  });
});

describe('what a swap writes', () => {
  it('writes the new food and leaves the meal and times alone', () => {
    const p = swapPatch(rice, 150, '  ');
    expect(p).toMatchObject({ kind: 'food', foodId: rice.id, name: 'Test rice', amount: 150, portion: '150 g', kcal: 195, protein: 4.1 });
    for (const k of ['own', 'proteinUnknown', 'range', 'label']) {
      expect(k in p).toBe(true);
      expect(p[k as keyof FoodEntry]).toBeUndefined();
    }
    for (const k of ['meal', 'date', 'at', 'eatenAt']) expect(k in p).toBe(false);
    expect(swapPatch(rice, 150, 'Jeera rice').name).toBe('Jeera rice');
  });
});

describe('swap, then Undo', () => {
  const cases: [string, FoodEntry, Partial<FoodEntry>][] = [
    ['a saved food with own numbers', entry({ own: true, kcal: 333 }), {}],
    ['a quick add with protein not known and no food', entry({ kind: 'quick', foodId: undefined, amount: undefined, protein: 0, proteinUnknown: true }), {}],
    ['an entry with no eaten time, moved to another meal in the same save', entry({ eatenAt: undefined }), { meal: 'dinner' }],
  ];
  for (const [name, e, extra] of cases) {
    it(`leaves ${name} identical`, async () => {
      const before = JSON.parse(JSON.stringify(e)) as FoodEntry;
      await db.entries.put(before);
      const edit = await updateEntry(before.id, { meal: before.meal, ...swapPatch(rice, 150, rice.name), ...extra });
      const swapped = (await db.entries.get(before.id))!;
      expect(swapped).toMatchObject({ kind: 'food', foodId: rice.id, name: 'Test rice', kcal: 195, date: before.date, at: before.at });
      expect('own' in swapped).toBe(false);
      expect('proteinUnknown' in swapped).toBe(false);
      expect(await undoEdit(edit!)).toBe(true);
      expect(await db.entries.get(before.id)).toStrictEqual(before);
    });
  }
});

describe('the entry form', () => {
  const html = (e: FoodEntry, f?: Food) => renderToStaticMarkup(<EntryInner entry={e} food={f} onDone={() => {}} />);
  it('offers a name and a swap on a saved food and a quick add', () => {
    for (const out of [html(entry(), dal), html(entry({ kind: 'quick', foodId: undefined }))]) {
      expect(out).toContain('>Name<');
      expect(out).toContain('It was something else');
      expect(out).not.toContain('Only this entry changes');
    }
  });
  it('offers a name but no swap on a free meal, and neither on a drink', () => {
    const free = html(entry({ kind: 'free', foodId: undefined }));
    expect(free).toContain('>Name<');
    expect(free).not.toContain('It was something else');
    const drink = html(entry({ kind: 'drink', foodId: undefined }));
    expect(drink).not.toContain('>Name<');
    expect(drink).not.toContain('It was something else');
  });
  it('gives a bridge meal its name but no swap', () => {
    const out = html(entry({ kind: 'bevel', foodId: undefined, bridgeMealId: 'b1' }));
    expect(out).toContain('>Name<');
    expect(out).not.toContain('It was something else');
  });
});
