import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { emptyMaster, type MasterState } from '../../src/football/master/state';
import { BigMomentView } from '../../src/screens/football/BigMomentCard';
import { LoanOutView } from '../../src/screens/football/players/LoanOutControls';
import { ChronicleView } from '../../src/screens/football/story/Chronicle';
import { StoryPackImportView } from '../../src/screens/football/story/StoryPackImport';

const noop = () => {};
const moment = { kind: 'title', date: '2026-12-08', text: 'Brabo are champions' } as const;
const pack = (p: Partial<Parameters<typeof StoryPackImportView>[0]> = {}) => html(<StoryPackImportView onFile={noop} onAsk={noop} onConfirm={noop} onCancel={noop} {...p} />);

describe('the big moment letter', () => {
  it('is a wood plate with the moment as its heading, the line, and two 48 px buttons', () => {
    const out = html(<BigMomentView moment={moment} onSend={noop} onLater={noop} />);
    expect(out).toMatch(/<h2[^>]*class="b12-bm-h"[^>]*>Big moment: Brabo are champions\.<\/h2>/);
    expect(out).toContain('Send this to the storymaster.');
    expect(out).toMatch(/class="b12-btn b12-btn-gold"[^>]*>Send the backup</);
    expect(out).toMatch(/class="b12-btn b12-btn-quiet"[^>]*>Not now</);
  });
  it('keeps busy and a legible error', () => {
    const out = html(<BigMomentView moment={moment} onSend={noop} onLater={noop} busy error="No room to save" />);
    expect(out).toMatch(/role="alert"[^>]*>[^<]*<b>Could not send\.<\/b> No room to save/);
    expect(out.match(/disabled=""/g)).toHaveLength(2);
  });
});

describe('the story pack box', () => {
  it('has a heading, a line, a 48 px label button over a focusable file input with its name', () => {
    const out = pack();
    expect(out).toContain('>Story pack</h3>');
    expect(out).toContain('Load a chapter the storymaster wrote.');
    expect(out).toMatch(/<label class="b12-sp-pick"><input type="file"[^>]*aria-label="Import a story pack"[^>]*class="b12-sp-file"/);
    expect(out).toContain('Choose a story pack');
  });
  it('shows each state as a plate with a word', () => {
    expect(pack({ result: { ok: true, chapter: 3 } })).toMatch(/b12-sp-ok[^>]*><b>Accepted\.<\/b> Chapter 3 is in\. It plays out from tonight\./);
    const refused = pack({ result: { ok: false, errors: ['a', 'b'] } });
    expect(refused).toContain('Refused.');
    expect(refused).toContain('This pack was refused:');
    expect(refused.match(/<li/g)).toHaveLength(2);
    expect(pack({ result: { undone: true } })).toContain('Undone.');
    expect(pack({ result: { undone: false, why: 'Too late.' } })).toContain('Too late.');
    const ask = pack({ undoChapter: 2, confirming: true });
    expect(ask).toContain('Check first.');
    expect(ask).toContain('Keep it');
  });
});

describe('the chronicle with nothing written', () => {
  it('opens with a wood header, the old sentence and where a chapter comes from', () => {
    const out = html(<ChronicleView master={undefined} lastPlayed="2026-12-12" />);
    expect(out).toMatch(/<h2>Chapter one is not written yet<\/h2>/);
    expect(out).toContain('The storymaster has not written a chapter yet.');
    expect(out).toMatch(/Story[^<]*Settings[^<]*Story pack/);
  });
  it('a chapter with no pages played yet still ends its page', () => {
    const m: MasterState = { ...emptyMaster(), chapters: [{ chapter: 1, importedOn: '2026-12-01', title: 'First days', opening: 'It began.', pages: [{ on: '2026-12-30', title: 'Future page', text: 'Future text.' }] }] };
    const out = html(<ChronicleView master={m} lastPlayed="2026-12-12" />);
    expect(out).toContain('It began.');
    expect(out).toContain('The pages open night by night as they are played.');
    expect(out).not.toContain('Future');
    expect(html(<ChronicleView master={{ ...m, chapters: [{ ...m.chapters[0], pages: [] }] }} lastPlayed="2026-12-12" />)).not.toContain('night by night');
  });
});

describe('No loans', () => {
  it('is a 48 px row with a real switch and a line', () => {
    const out = html(<LoanOutView player={{ id: 'p' }} onNoLoan={noop} onRecall={noop} />);
    expect(out).toMatch(/<label class="b12-loan-row"><span><b>No loans<\/b><small>Other clubs can&#x27;t borrow this player\.<\/small><\/span><input type="checkbox" role="switch" class="sw"/);
    expect(out).not.toContain('On loan at');
  });
  it('out on loan: the host crest, the link and Recall, or Recall requested', () => {
    const out = html(<LoanOutView player={{ id: 'p', noLoan: true }} stay={{ clubId: 'ars', recallOn: undefined }} onNoLoan={noop} onRecall={noop} />);
    expect(out).toContain('On loan at');
    expect(out).toContain('b12-p46');
    expect(out).toMatch(/class="b12-btn b12-btn-quiet b12-loan-btn"[^>]*>Recall</);
    expect(html(<LoanOutView player={{ id: 'p' }} stay={{ clubId: 'ars', recallOn: '2026-12-09' }} onNoLoan={noop} onRecall={noop} />)).toContain('Recall requested');
  });
  it('the file has no byte order mark', () => {
    expect(readFileSync('src/screens/football/players/LoanOutControls.tsx')[0]).not.toBe(0xef);
  });
});
