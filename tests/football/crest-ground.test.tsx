import 'fake-indexeddb/auto';
import './helpers/windowStub';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { setTargets } from '../../src/db/actions';
import { HealthDB, db, setDatabase } from '../../src/db/db';
import { clubCrestHtml, crestSvg } from '../../src/football/art/crest';
import { CLUBS, clubById } from '../../src/football/data/load';
import { loadClubPage, loadLeague } from '../../src/football/store/league';
import { playDue } from '../../src/football/store/play';
import { foundClub } from '../../src/football/store/save';
import { Crest } from '../../src/screens/football/cup/CupArt';
import { ClubPageView } from '../../src/screens/football/league/ClubPage';
import { TonightLead } from '../../src/screens/football/league/Calendar';
import { CrestLadder, LeagueHead } from '../../src/screens/football/league/LeagueHome';
import { FinalTable, Table } from '../../src/screens/football/league/Table';
import { ScoreBug } from '../../src/screens/football/match/Broadcast';
import { CornerBug } from '../../src/screens/football/match/Corner';
import { Board } from '../../src/screens/football/match/MatchBits';
import { ClubBadge } from '../../src/screens/football/world/Fog';

/** Containers that are a painting's own night sky or dark plate: a crest may sit straight in these. */
const SKY = ['crest-ground', 'mx-bug', 'mx-gcrest', 'lth-cr'];

/** Every crest element (a drawn badge or a painted one's wrapper) in the markup that has no near-black ancestor. */
function bareCrests(markup: string): string[] {
  const VOID = new Set(['img', 'br', 'hr', 'input', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'ellipse', 'polygon', 'polyline', 'use', 'stop']);
  const stack: { tag: string; cls: string }[] = [];
  const bare: string[] = [];
  for (const m of markup.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*?)(\/?)>/g)) {
    const [, close, tag, attrs, self] = m;
    if (close) {
      let i = stack.length - 1;
      while (i >= 0 && stack[i].tag !== tag) i--;
      if (i >= 0) stack.length = i;
      continue;
    }
    const cls = /class="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const words = cls.split(/\s+/);
    const isCrest = (tag === 'svg' && (words.includes('fb-crest') || words.includes('fb-kc'))) || (tag === 'span' && words.includes('fb-crest-pw'));
    const inCrest = stack.some((s) => s.cls.split(/\s+/).some((w) => w === 'fb-crest-pw' || w === 'fb-crest' || w === 'fb-kc'));
    if (isCrest && !inCrest && !stack.some((s) => SKY.some((k) => s.cls.split(/\s+/).includes(k))) && !words.some((w) => SKY.includes(w))) bare.push(`<${tag} class="${cls}">`);
    if (!self && !VOID.has(tag)) stack.push({ tag, cls });
  }
  return bare;
}

const countCrests = (markup: string) => (markup.match(/<svg class="fb-(?:crest|kc)\b|<span class="fb-crest-pw"/g) ?? []).length;

let n = 0;
beforeEach(async () => {
  setDatabase(new HealthDB(`fb-crest-ground-${++n}`));
  await db.open();
  await setTargets({ kcalMin: 2000, kcalMax: 2300, proteinG: 140, steps: 8000, waterMl: 0, sleepMin: 450, sessionsPerWeek: 3 }, '2026-01-01');
  await foundClub('2026-11-01', { shirt: 'A1', crest: 'a' });
  await playDue(new Date('2026-11-06T12:00:00').getTime());
});

const own = crestSvg(1, 'a', 30);
const side = (id: string, c: string) => ({ id, crest: c, n: 1 });

describe('crests never sit on the aurora', () => {
  it('the checker itself sees a bare crest and a plated one', () => {
    expect(bareCrests(`<div><svg class="fb-crest" width="1"><path d="M0"/></svg></div>`)).toHaveLength(1);
    expect(bareCrests(`<span class="fb-art crest-ground"><svg class="fb-kc"><path d="M0"></path></svg></span><i>x</i>`)).toHaveLength(0);
    expect(bareCrests(`<span class="crest-ground"><span class="fb-crest-pw"><img class="fb-crest-p"><svg class="fb-kc"></svg></span></span>`)).toHaveLength(0);
  });

  it('the league table rows, the ladder, the head and the final table', async () => {
    const l = (await loadLeague())!;
    const rows = l.tables[5];
    for (const out of [
      html(<Table tier={5} rows={rows} own={own} />),
      html(<CrestLadder rows={rows} own={own} up={2} down={3} division="D" />),
      html(<LeagueHead crest={crestSvg(1, 'a', 76)} pos={3} division="D" line="x" />),
      html(<FinalTable tier={5} rows={rows} division="D" own={own} ended="1 Jan" />),
    ]) {
      expect(countCrests(out)).toBeGreaterThan(0);
      expect(bareCrests(out)).toEqual([]);
    }
  });

  it('the club page header', async () => {
    const l = (await loadLeague())!;
    const id = l.tables[5].find((r) => r.id !== 'bra')!.id;
    const out = html(<ClubPageView d={(await loadClubPage(id))!} />);
    expect(countCrests(out)).toBeGreaterThan(0);
    expect(bareCrests(out)).toEqual([]);
  });

  it('fixtures and the scoreboards: tonight lead, the whistle Board, the cup Crest, the fog badge', () => {
    const opp = clubById(CLUBS.find((c) => c.kind !== 'own')!.id);
    const them = clubCrestHtml(opp, 40);
    for (const out of [
      html(<TonightLead us={own} them={them} name="X" line="y" />),
      html(<Board sides={[side('bra', own), side(opp.id, them)]} />),
      html(<Crest id={opp.id} size={28} />),
      html(<Crest id={opp.id} size={120} />),
      html(<Crest id="bra" size={28} own={{ step: 1, opt: 'a' }} />),
      html(<ClubBadge id={opp.id} />),
    ]) {
      expect(countCrests(out)).toBeGreaterThan(0);
      expect(bareCrests(out)).toEqual([]);
    }
  });

  it('the broadcast header plates its crests, and the corner bug keeps its own dark plate', () => {
    const sides = [{ name: 'Brabo', short: 'BRA', crest: own, n: 0, ours: true }, { name: 'Them', short: 'THM', crest: clubCrestHtml(clubById('bar'), 30), n: 0, ours: false }] as const;
    const bug = html(<ScoreBug sides={[sides[0], sides[1]]} minute={10} />);
    expect(bug).toContain('mb-cr crest-ground');
    expect(bareCrests(bug)).toEqual([]);
    expect(bareCrests(html(<CornerBug sides={[sides[0], sides[1]]} minute={10} />))).toEqual([]);
  });

  it('the four hard crests render on the ground (Barcelona, Real Madrid, Porto, Manchester City)', () => {
    for (const id of ['bar', 'rma', 'ct-por', 'mci']) {
      const out = html(<ClubBadge id={id} size={64} />);
      expect(out, id).toContain('crest-ground');
      expect(bareCrests(out), id).toEqual([]);
    }
  });
});

/** Files that draw a crest without a `crest-ground` of their own, and why that is right. */
const ALLOWED: Record<string, string> = {
  'football/TonightHero.tsx': "the hero's own night sky (painting) holds the crest",
  'football/match/Live.tsx': 'every use is in the corner bug (dark plate), the goal scene (own ground) or carries crest-ground itself',
  'football/Match.tsx': 'hands the crest to Board, which plates it',
  'football/club/ClubHome.tsx': 'hands the crest to DuskFoot, whose medallion is the crest ground',
  'football/league/League2.tsx': 'hands the crest to LeagueHead, CrestLadder, Table and Cup, which plate it',
  'football/cup/CupMatch.tsx': 'uses the cup Crest, which plates itself (CupArt)',
  'football/cup/CupRun.tsx': 'uses the cup Crest, which plates itself (CupArt)',
  'football/cup/CupScreens.tsx': 'uses the cup Crest, which plates itself (CupArt)',
  'football/desk/Market.tsx': 'uses ClubBadge, which plates itself (Fog)',
  'football/tree/TreeScreens.tsx': 'its Crest is the era glyph on a glass card, not a club crest',
  'football/moments/RivalBorn.tsx': 'the crest sits in the Orb, whose disc is the crest ground',
  'proto/SceneCheck.tsx': 'dev harness',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) ? [p] : [];
  });
}

describe('every file that draws a crest wraps it or says why not', () => {
  const root = join(process.cwd(), 'src', 'screens');
  const DRAWS = /\b(?:crestSvg|clubCrestHtml|kitCrest)\(|<Crest\b|<ClubBadge\b/;
  const callers = files(root).map((p) => ({ rel: p.slice(root.length + 1).replace(/\\/g, '/'), src: readFileSync(p, 'utf8') })).filter((f) => DRAWS.test(f.src));

  it('finds the callers', () => expect(callers.length).toBeGreaterThan(15));
  it.each(callers.map((f) => [f.rel, f.src] as const))('%s', (rel, src) => {
    if (rel in ALLOWED) return;
    expect(src.includes('crest-ground'), `${rel} draws a crest: give it crest-ground or add it to ALLOWED with a reason`).toBe(true);
  });
  it('the allowlist has no stale entries', () => {
    for (const k of Object.keys(ALLOWED)) expect(callers.some((f) => f.rel === k), k).toBe(true);
  });
});
