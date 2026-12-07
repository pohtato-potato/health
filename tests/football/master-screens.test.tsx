import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterState } from '../../src/football/master/state';
import type { FbSave } from '../../src/football/store/tables';
import { ChronicleView } from '../../src/screens/football/story/Chronicle';
import { StoryPackImport, StoryPackImportView } from '../../src/screens/football/story/StoryPackImport';

const noop = () => {};
const view = (p: Partial<Parameters<typeof StoryPackImportView>[0]>) => html(<StoryPackImportView onFile={noop} onAsk={noop} onConfirm={noop} onCancel={noop} {...p} />);
const master = (o: Partial<MasterState> = {}): MasterState => ({
  ...emptyMaster(), chapter: 2, notebook: 'SECRET-NOTEBOOK', wishlist: [{ want: 'SECRET-WISH', chapter: 1 }],
  queue: [{ id: 'q', on: '2026-12-20', move: { type: 'chat', speaker: 'SECRET-QUEUE', text: 'SECRET-QUEUE' } }],
  chapters: [
    { chapter: 1, importedOn: '2026-12-01', title: 'First days', opening: 'It began.', pages: [{ on: '2026-12-03', title: 'Early page', text: 'Early text.' }] },
    { chapter: 2, importedOn: '2026-12-08', title: 'Second wind', opening: 'It went on.', pages: [{ on: '2026-12-10', title: 'Past page', text: 'Past text.' }, { on: '2026-12-30', title: 'Future page', text: 'Future text.' }] },
  ], ...o,
});

describe('story pack import', () => {
  it('import shows the chapter on success', () => {
    const out = view({ result: { ok: true, chapter: 3 } });
    expect(out).toContain('Import a story pack');
    expect(out).toContain('Chapter 3 is in. It plays out from tonight.');
  });
  it('import lists every error on refusal', () => {
    const out = view({ result: { ok: false, errors: ['chapter: a whole number from 1', 'writtenAt: a YYYY-MM-DD date'] } });
    expect(out).toContain('This pack was refused:');
    expect(out).toContain('chapter: a whole number from 1');
    expect(out).toContain('writtenAt: a YYYY-MM-DD date');
  });
  it('undo asks first', () => {
    expect(view({ undoChapter: 2 })).toContain('Undo chapter 2');
    const out = view({ undoChapter: 2, confirming: true });
    expect(out).toContain('Undo chapter 2: removes what it hasn&#x27;t played yet; what already happened stays.');
  });
  it('undo appears only within 7 days', () => {
    const save = { master: { ...master(), lastImport: { chapter: 2, on: '2026-12-08', at: 0, prevNotebook: '', prevWishlist: [] } } } as unknown as FbSave;
    expect(html(<StoryPackImport save={save} today="2026-12-15" />)).toContain('Undo chapter 2');
    expect(html(<StoryPackImport save={save} today="2026-12-16" />)).not.toContain('Undo chapter');
    expect(html(<StoryPackImport save={{} as FbSave} today="2026-12-09" />)).not.toContain('Undo chapter');
  });
});

describe('the chronicle', () => {
  it('lists chapters newest first and hides future pages', () => {
    const out = html(<ChronicleView master={master()} lastPlayed="2026-12-12" />);
    expect(out.indexOf('Second wind')).toBeGreaterThan(-1);
    expect(out.indexOf('Second wind')).toBeLessThan(out.indexOf('First days'));
    expect(out).toContain('Past page');
    expect(out).toContain('Early page');
    expect(out).not.toContain('Future page');
    expect(out).not.toContain('Future text.');
  });
  it('shows a page only once its night is played, never on the day itself', () => {
    const m = master();
    expect(html(<ChronicleView master={m} lastPlayed="2026-12-09" />)).not.toContain('Past page');
    expect(html(<ChronicleView master={m} lastPlayed="2026-12-10" />)).toContain('Past page');
    expect(html(<ChronicleView master={m} />)).not.toContain('Early page');
  });
  it('says so when there is nothing yet', () => {
    expect(html(<ChronicleView master={undefined} lastPlayed="2026-12-12" />)).toContain('The storymaster has not written a chapter yet.');
  });
  it('chronicle never renders notebook or wishlist text', () => {
    const out = html(<ChronicleView master={master()} lastPlayed="2026-12-31" />);
    expect(out).not.toContain('SECRET');
  });
});
