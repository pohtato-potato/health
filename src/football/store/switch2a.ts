import type { DayKey } from '../../domain/dates';
import { carrySponsorWalkouts, carryTalks } from '../market/talks';
import { placesOf } from '../players/places';
import { seedScouts } from '../scouts/scouts';
import { AXES } from '../types';
import type { World } from './play';
import { linkId, membersOf } from './players';
import { nextLeagueTier } from './tonight';
import { openStoredPacks } from './tree';

export function switchTo2a(w: World, date: DayKey): void {
  if (w.save.switch2a) return;
  w.save.switch2a = { on: date };
  openStoredPacks(w.save, date, w.bundles.values(), w);
  carryTalks(w.save);
  carrySponsorWalkouts(w.save);
  w.save.scouts ??= seedScouts(w.save, nextLeagueTier(w.save, w.season));
}

/** A link names a habit or exercise, whose player id is derived from that source. */
export function dropDepartedYouthLinks(w: World): boolean {
  const ids = new Set<string>();
  for (const p of w.roster.values()) {
    if (p.status === 'left') continue;
    ids.add(p.id);
    for (const ref of p.refs ?? []) ids.add(linkId({ kind: 'exercise', id: ref }));
  }
  let dropped = false;
  w.squad = w.squad.map((y) => {
    if (!y.link || ids.has(linkId(y.link))) return y;
    dropped = true;
    const unlinked = { ...y };
    delete unlinked.link;
    return unlinked;
  });
  return dropped;
}

/** The day's ratings and departures decide which team-sheet references still belong to the four. */
export function cleanSquadPicks(w: World, date: DayKey, switching: boolean): void {
  const members = membersOf(w.roster, placesOf(w.roster, w.squad, date).filled);
  const ids = new Set(members.map((p) => p.id));
  const { save } = w;
  // The legacy armband names a unit. The team sheet's captains name players.
  if (switching && save.captain && !members.some((p) => p.unit === save.captain)) delete save.captain;
  const chem = save.chem;
  if (switching && chem) {
    save.chem = { ...chem };
    for (const unit of AXES) {
      const old = chem[unit];
      if (old) save.chem[unit] = { ...old, xi: old.xi.filter((id) => ids.has(id)) };
    }
  }
  const old = save.sheet;
  if (!old) return;
  const sheet = { ...old };
  if (old.picks) sheet.picks = { ...old.picks };
  if (old.captains) sheet.captains = { ...old.captains };
  const lost = new Set<string>();
  for (const unit of AXES) {
    const picks = sheet.picks?.[unit];
    if (picks && sheet.picks) {
      for (const id of picks) if (!ids.has(id)) lost.add(id);
      sheet.picks[unit] = picks.filter((id) => ids.has(id));
    }
    const captain = sheet.captains?.[unit];
    if (captain && !ids.has(captain)) {
      lost.add(captain);
      delete sheet.captains?.[unit];
    }
  }
  if (sheet.setPiece && !ids.has(sheet.setPiece)) {
    lost.add(sheet.setPiece);
    delete sheet.setPiece;
  }
  save.sheet = sheet;
  if (lost.size) w.news.push({ id: `${date}:switch2a-sheet`, date, kind: 'club', text: `The team sheet lost ${lost.size} picks to the new squad of 24; the highest ratings fill in.` });
}
