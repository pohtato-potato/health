// The world in fog (desk-and-world spec §3–4, Fork 2). Rules only; made-up clubs and days.
import { describe, expect, it } from 'vitest';
import { emptyDesk, type Die, type Effect } from '../src/football/desk/types';
import {
  BASICS, beforeAfter, factsOf, FACT_WEIGHT, FACTS, knownPct, MET_BEFORE, nextFacts, pctOf, revealFor,
  scoutLevelOf, scoutReports, TABLE_PCT, worldSeen, type Fact, type FogSource,
} from '../src/football/fog/fog';
import { reportOf, stillHidden } from '../src/football/fog/report';
import { readOf } from '../src/football/matchday';
import { readScouted, scoutLevel, isScouted } from '../src/football/store/paused';

const spend = (day: string, effects: Effect[], value: Die['value'] = 4) => ({ id: `${day}:Pace`, day, axis: 'Pace' as const, value, job: 'scout' as const, effects });

describe('known % (spec §4)', () => {
  it('the table gives 20%; the eight facts make up the rest, to 100', () => {
    expect(TABLE_PCT + FACTS.reduce((t, f) => t + FACT_WEIGHT[f], 0)).toBe(100);
    expect(pctOf([])).toBe(20);
    expect(pctOf(FACTS)).toBe(100);
    // p3-scout: a club scout from nothing brings kit, rating, style and weak side: 20% to 65%.
    expect(pctOf(nextFacts(new Set(), 4))).toBe(65);
  });

  it('an unknown club is fogged; Brabo and World Cup nations never are', () => {
    const src: FogSource = { met: [], fog: { since: '2030-01-01', old: [] } };
    expect(knownPct(src, 'c1')).toBe(20);
    expect(scoutLevel(src, 'c1')).toBe('none');
    expect(knownPct(src, 'bra')).toBe(100);
    expect(knownPct(src, 'nat:br')).toBe(100);
  });

  it('meeting a club gives the basics: style, not the weak side', () => {
    const src: FogSource = { met: ['c1'], fog: { since: '2030-01-01', old: [] } };
    expect([...factsOf(src, 'c1')].sort()).toEqual([...BASICS].sort());
    expect(scoutLevel(src, 'c1')).toBe('style');
    expect(isScouted(src, 'c1')).toBe(false);
  });

  it('on the current save, clubs met before the fog keep what they had (12.8 a); the rest is fog', () => {
    const src: FogSource = { met: ['c1', 'c2'], fog: { since: '2030-01-01', old: ['c1'] } };
    expect([...factsOf(src, 'c1')].sort()).toEqual([...MET_BEFORE].sort());
    expect(scoutLevel(src, 'c1')).toBe('full');
    expect(knownPct(src, 'c1')).toBe(90);
    expect(scoutLevel(src, 'c2')).toBe('style');
    expect(knownPct(src, 'c3')).toBe(20);
    // A save not yet stamped treats every club met as met before the fog.
    expect(scoutLevel({ met: ['c2'] }, 'c2')).toBe('full');
  });

  it('a scouting lead from the pick of three makes a club scouted', () => {
    expect(scoutLevel({ met: [], scouted: ['c3'], fog: { since: '2030-01-01', old: [] } }, 'c3')).toBe('full');
  });

  it('watching a club as tonight’s opponent adds its style, and its weak side on a 3 or more', () => {
    const w = (level: 'style' | 'full'): FogSource => ({ met: [], fog: { since: '2030-01-01', old: [] }, desk: { ...emptyDesk(), spends: [spend('2030-03-05', [{ kind: 'watch', club: 'c1', level }])] } });
    expect(scoutLevel(w('style'), 'c1')).toBe('style');
    expect(scoutLevel(w('full'), 'c1')).toBe('full');
  });

  it('a scout report counts from the morning after the trip ends', () => {
    const desk = { ...emptyDesk(), spends: [spend('2030-03-05', [{ kind: 'scout', target: 'c1', reveal: { c1: ['kit', 'rating', 'style', 'weak'] }, before: 20, after: 65 }])] };
    const src: FogSource = { met: [], fog: { since: '2030-01-01', old: [] }, desk };
    expect(knownPct(src, 'c1', '2030-03-05')).toBe(20);
    expect(knownPct(src, 'c1', '2030-03-06')).toBe(65);
    expect(scoutLevel(src, 'c1', '2030-03-06')).toBe('full');
    // The desk plans with a report still on its way.
    expect(knownPct(src, 'c1')).toBe(65);
    expect(scoutReports(desk)).toHaveLength(1);
  });

  it('scouted replaces "met before" on the tactics board: a club met now reads style only', () => {
    const src: FogSource = { met: ['c1'], fog: { since: '2030-01-01', old: [] } };
    const read = readOf({ tactic: 'press', width: 'left' }, { id: 'c1', style: 'possession' }, readScouted(scoutLevel(src, 'c1')));
    expect(read.scouted).toBe(true);
    expect(read.weakKnown).toBe(false);
    expect(read.widthRight).toBe(false);
    expect(scoutLevelOf(new Set<Fact>(['weak']))).toBe('none');
  });

  it('how much of the world is seen is the mean known % of its clubs', () => {
    const src: FogSource = { met: ['c1'], fog: { since: '2030-01-01', old: ['c1'] } };
    expect(worldSeen(src, ['c1', 'c2'])).toBe(55);
    expect(worldSeen(src, ['bra'])).toBe(100);
  });
});

describe('what a trip brings back', () => {
  it('a club: the next four facts in order; a thin trip one fewer', () => {
    const cs = [{ id: 'c1', facts: new Set<Fact>(['kit', 'rating', 'style', 'known']) }];
    expect(revealFor('c1', cs)).toEqual({ c1: ['weak', 'hidden', 'manager', 'history'] });
    expect(revealFor('c1', cs, true)).toEqual({ c1: ['weak', 'hidden', 'manager'] });
    expect(beforeAfter(cs, revealFor('c1', cs))).toEqual([60, 100]);
  });

  it('a division or abroad: every club’s crest, rating and style, never its secrets', () => {
    const cs = [{ id: 'c1', facts: new Set<Fact>() }, { id: 'c2', facts: new Set<Fact>(['kit', 'rating', 'style']) }];
    expect(revealFor('div:5', cs)).toEqual({ c1: ['kit', 'rating', 'style'] });
    expect(revealFor('div:5', cs, true)).toEqual({ c1: ['kit', 'rating'] });
    expect(beforeAfter(cs, revealFor('div:5', cs))).toEqual([35, 50]);
  });
});

describe('a scout comes back (p3-scout)', () => {
  it('says what was found, known % before and after, what is still hidden, in the scout’s voice', () => {
    const e = { kind: 'scout' as const, target: 'c1', reveal: { c1: ['kit', 'rating', 'style', 'weak'] as Fact[] }, before: 20, after: 65 };
    const r = reportOf(e, '2030-03-05', { name: () => 'Hospital Porters FC', known: () => new Set<Fact>(['kit', 'rating', 'style', 'weak']), player: () => 'A player' });
    expect(r).toMatchObject({ club: 'c1', before: 20, after: 65, found: ['kit', 'rating', 'style', 'weak'], hidden: ['known', 'hidden', 'manager', 'history'] });
    expect(r.line.length).toBeGreaterThan(0);
    expect(r.line).not.toMatch(/\{\w+\}/);
    expect(stillHidden(r, '2030-03-05')).toMatch(/known ability and hidden ability/);
  });

  it('a division report counts the clubs that gave something up', () => {
    const e = { kind: 'scout' as const, target: 'div:5', reveal: { c1: ['kit'] as Fact[], c2: [] as Fact[] }, before: 30, after: 35 };
    const r = reportOf(e, '2030-03-05', { name: () => 'Division Five', known: () => new Set<Fact>(), player: () => '' });
    expect(r.clubs).toBe(1);
    expect(r.line).toContain('Division Five');
  });
});
