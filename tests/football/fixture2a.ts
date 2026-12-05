import { defaultSettings } from '../../src/db/actions';
import { addDays, type DayKey } from '../../src/domain/dates';
import type { ExerciseDef } from '../../src/domain/plan';
import type { SetEntry, TrainingSession } from '../../src/domain/types';
import { firstCard } from '../../src/football/players/cards';
import { playersOn } from '../../src/football/players/catalogue';
import type { FbPlayer } from '../../src/football/players/types';
import type { Health } from '../../src/football/store/gather';
import type { FbSquadRow } from '../../src/football/store/tables';

export function fixture2a(date: DayKey = '2026-12-05') {
  const older = addDays(date, -35);
  const recent = addDays(date, -7);
  const exercises = Array.from({ length: 33 }, (_, i): ExerciseDef => ({
    id: `lift-${i + 1}`, name: `Lift ${String(i + 1).padStart(2, '0')}`, order: String(i + 1),
    sets: 1, reps: [8, 12], load: 'single', startKg: 10,
  }));
  const sessions = [older, recent].map((day, i): TrainingSession => ({
    id: `session-${i + 1}`, date: day, session: 'A', planName: 'Test plan', startedAt: Date.parse(day),
    short: false, status: 'done', exercises: exercises.slice(i ? 0 : 22, i ? 22 : undefined).map((e) => e.id),
  }));
  const sets: SetEntry[] = sessions.flatMap((s) => s.exercises.map((id, i) => ({
    id: `${s.id}:${id}`, sessionId: s.id, date: s.date, session: s.session, exerciseId: id,
    exercise: exercises.find((e) => e.id === id)!.name, setNo: 1, side: 'both', loadKg: 10, reps: 10, at: s.startedAt + i + 1,
  })));
  const meal = { kcal: 600, protein: 40 };
  const h: Health = {
    settings: {
      ...defaultSettings(),
      checklist: ['stretch', 'journal', 'read'].map((id) => ({ id, name: id, slots: ['am'], active: true })),
      plan: { format: 'health-plan', version: 1, name: 'Test plan', from: older, rotation: ['A'],
        sessions: [{ id: 'A', name: 'A', focus: 'Strength', minutes: 45, exercises, short: [] }], flags: [] },
    },
    days: new Map([[older, { date: older, weightKg: 70 }], [date, {
      date, steps: 18000, office: true, weightKg: 70, sleep: { asleep: 1380, woke: 420, rested: 4 },
    }]]),
    sessions, sets, kcal: new Map([[date, { kcal: 1800, protein: 120, n: 3 }]]),
    meals: new Map([[date, { breakfast: meal, lunch: meal, dinner: meal }]]),
    measures: [{ date, waist: 80 }], walks: [{ date, km: 5 }], routes: [],
  };
  const roster = new Map(playersOn(h, date).map((p, i): [string, FbPlayer] => {
    const overall = 90 - i;
    return [p.id, { ...p, on: date, overall, status: 'squad', ...firstCard(overall, date, p.signed),
      apps: 10, goals: 2, saves: 1, seasons: [1], limitBreaks: [], trail: [[date, overall]] }];
  }));
  const youth = (['Rest', 'Shape', 'Routine'] as const).map((axis, i): FbSquadRow => ({
    id: `s1:y${i}:${older}`, name: `${axis} youngster`, axis, kind: 'youth', potential: 4, growth: 3,
    what: axis, exercise: false, season: 1, logged: [], status: 'growing',
  }));
  return { date, h, roster, youth };
}
