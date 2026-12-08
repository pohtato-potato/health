import type { ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../../db/db';
import { dayOfLogging, type DayKey } from '../../../domain/dates';
import { clubFog } from '../../../football/store/fog';
import { deskFinds, DESK_MAX, ticketOf, type DeskCard } from '../../../football/look/scouts';
import { scoutIdle, scoutTargets, targetName, type Scout, type ScoutWorld } from '../../../football/scouts/scouts';
import { loadScouts, setAssignment } from '../../../football/store/scouts';
import type { FbSave } from '../../../football/store/tables';
import { xiOf } from '../../../football/world/people';
import type { Person } from '../../../football/world/types';
import { DeskCards, ScoutTicket } from '../b12/club/Tickets';

export function ScoutsView({ scouts, world, assign, save, today = dayOfLogging(Date.now()), desk = [] }: {
  scouts: Scout[];
  world: ScoutWorld;
  assign?: (id: Scout['id'], target: string) => void;
  /** For the storymaster's return dates ("Back on 12 Dec"). */
  save?: Pick<FbSave, 'master' | 'lastPlayed'>;
  today?: DayKey;
  /** What the scouts found, newest first (`deskFinds`). */
  desk?: DeskCard[];
}) {
  const targets = scoutTargets(world);
  return (
    <div className="b12-dk">
      <div className="b12-tkts">
        {scouts.map((s) => {
          const picker: ReactNode = (
            <div className="b12-tkt-pick">
              <label htmlFor={`scout-pick-${s.id}`}>Send {s.name.split(' ')[0]} to</label>
              <select id={`scout-pick-${s.id}`} className="kb-select b12-select" aria-label={`${s.name}'s assignment`} value={s.target} onChange={(e) => assign?.(s.id, e.target.value)}>
                {!targets.some((t) => t.id === s.target) && <option value={s.target}>{targetName(world, s.target)}</option>}
                {targets.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              {scouts.some((other) => other.id !== s.id && other.target === s.target) && <span className="b12-tkt-note">Two scouts share this.</span>}
              {scoutIdle(world, s.target) && <span className="b12-tkt-note">Nothing left to find here.</span>}
            </div>
          );
          const t = ticketOf(s, world, save, today);
          return <ScoutTicket key={s.id} t={t}>{picker}</ScoutTicket>;
        })}
      </div>
      <DeskCards cards={desk} />
    </div>
  );
}

/** The people behind the newest reports, the clubs' elevens, and what is known of each club: read once, then pure. */
async function loadDesk(save: FbSave): Promise<DeskCard[]> {
  const recent = [...(save.scoutLog ?? [])].sort((a, b) => b.day.localeCompare(a.day)).slice(0, DESK_MAX * 2);
  const ids = [...new Set(recent.flatMap((r) => r.e.people ?? []))];
  const people = new Map<string, Person>();
  for (const p of await db.fbPeople.bulkGet(ids)) if (p) people.set(p.id, p);
  const clubs = [...new Set([...people.values()].flatMap((p) => (p.clubId ? [p.clubId] : [])))];
  const xi = new Map<string, Set<string>>();
  for (const club of clubs) xi.set(club, new Set(xiOf(await db.fbPeople.where('clubId').equals(club).toArray(), club).map((p) => p.id)));
  return deskFinds({
    save,
    person: (id) => people.get(id),
    inXi: (id, club) => xi.get(club)?.has(id) ?? false,
    clubFacts: (club) => clubFog(save, club).facts,
  });
}

export function Scouts() {
  const data = useLiveQuery(async () => {
    const model = await loadScouts();
    if (!model) return null;
    const save = await db.fbSave.get('save');
    return { model, save, desk: save ? await loadDesk(save) : [] };
  }, []);
  if (data === undefined) return null;
  if (!data) return <p className="fb-s">The scouts start work after the next night plays.</p>;
  return <ScoutsView {...data.model} save={data.save} desk={data.desk} assign={(id, target) => void setAssignment(id, target)} />;
}
