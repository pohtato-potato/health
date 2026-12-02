/**
 * Reads the text of Hevy screenshots into a workout. Pure: lines in, a workout out, no storage.
 * The text can be clean (typed) or raw OCR with slips ("tkm", "75kgx2", "Th33min"), so every
 * pattern is forgiving, and anything fixed or guessed is marked `unsure` for the check screen.
 */

export interface HevySet {
  setNo: number;
  /** Per dumbbell, or the machine/cable number. Null for bodyweight and holds. */
  loadKg: number | null;
  reps?: number;
  seconds?: number;
  /** Set when the reader guessed or corrected something in this row. */
  unsure?: string;
}

export interface HevyExercise {
  /** The name as Hevy shows it, possibly with an OCR slip. */
  name: string;
  sets: HevySet[];
}

export interface HevyCardio {
  kind: 'treadmill' | 'walk' | 'run' | 'cycle' | 'cross-trainer' | 'other';
  name: string;
  km?: number;
  minutes?: number;
}

export interface HevyWorkout {
  kind: 'workout' | 'routine';
  title?: string;
  /** Local date, YYYY-MM-DD. Null on a routine page, or when it could not be read. */
  date: string | null;
  /** Local start time, HH:MM. */
  startTime: string | null;
  minutes?: number;
  /** Hevy's own totals, where the page has them. */
  totals: { volumeKg?: number; sets?: number };
  exercises: HevyExercise[];
  cardio: HevyCardio[];
  warnings: string[];
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** OCR slips inside a number: letters that stand for digits. */
const DIGIT_SLIPS: Record<string, string> = { O: '0', o: '0', l: '1', I: '1', i: '1', '|': '1', t: '1', T: '1', S: '5', s: '5', B: '8', Z: '2' };

function fixDigits(s: string): { value: string; slipped: boolean } {
  let slipped = false;
  const value = s.replace(/[OolIi|tTSsBZ]/g, (c) => {
    slipped = true;
    return DIGIT_SLIPS[c];
  });
  return { value, slipped };
}

function lev(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const d: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[n];
}

/** Edit distance, for the name matcher. */
export function editDistance(a: string, b: string): number {
  return lev(a, b);
}

/** Does any word of the line look like `word`, within a couple of slips? */
function hasWord(line: string, word: string, slack = 1): boolean {
  return line
    .toLowerCase()
    .split(/[^a-z]+/)
    .some((w) => w.length >= word.length - 2 && lev(w, word) <= slack);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "Tuesday, Dec 1, 2026, 17:35" and its slips ("ueaday, Dec 1,2026, 1735", "Dec 2. 2026, 17-35"). */
export function parseDateLine(line: string): { date: string; time: string } | null {
  const m = /\b([A-Za-z]{3})[a-z]*\.?\s+([0-9OlI]{1,2})\s*[.,]?\s*(20[0-9]{2})\s*[.,]?\s*(\d{1,2})\s*[:.\-]?\s*(\d{2})\s*([AaPp][Mm])?/.exec(line);
  if (!m) return null;
  const mon = MONTHS.indexOf(m[1].toLowerCase());
  if (mon < 0) return null;
  const day = Number(fixDigits(m[2]).value);
  if (!(day >= 1 && day <= 31)) return null;
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  if (m[6]) {
    const pm = m[6].toLowerCase() === 'pm';
    if (hour === 12) hour = pm ? 12 : 0;
    else if (pm) hour += 12;
  }
  if (hour > 23 || minute > 59) return null;
  return { date: `${m[3]}-${pad(mon + 1)}-${pad(day)}`, time: `${pad(hour)}:${pad(minute)}` };
}

/** Minutes from "1h 33min", "45min", "1h", "Th33min", "thiSmin". */
export function parseMinutes(text: string): number | null {
  const hm = /([0-9tTlIiO|]{0,2})\s*h\s*([0-9OoSsIil|]{1,2})?\s*min\b/.exec(text) ?? /([0-9tTlIiO|]{1,2})\s*h\b(?!\w)/.exec(text);
  if (hm) {
    const h = hm[1] ? Number(fixDigits(hm[1]).value) || 1 : 1;
    const mm = hm[2] ? Number(fixDigits(hm[2]).value) : 0;
    if (h <= 12 && mm < 60) return h * 60 + mm;
  }
  const m = /(?:^|\s)([0-9OoSsIil|]{1,3})\s*min\b/.exec(text);
  if (m) {
    const v = Number(fixDigits(m[1]).value);
    if (v >= 0 && v < 600) return v;
  }
  return null;
}

/** Seconds from "30s", "1min 5s", "20min", "0s", "1h 5min". */
function parseDurationSeconds(text: string): number | null {
  const h = /(\d+)\s*h\b/.exec(text);
  const m = /(\d+)\s*min\b/.exec(text);
  const s = /(\d+)\s*s\b/.exec(text);
  if (!h && !m && !s) return null;
  return (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0);
}

/** Possible readings of the volume printed on the page ("7,2275kg" has lost its point). */
function volumeCandidates(raw: string): number[] {
  const out: number[] = [];
  const cleaned = raw.replace(/\s/g, '');
  const commaThen4 = /,\d{4}$/.test(cleaned) && !cleaned.includes('.');
  const plain = Number(cleaned.replace(/,/g, ''));
  if (Number.isFinite(plain)) out.push(plain);
  if (commaThen4 && Number.isFinite(plain)) out.push(plain / 10);
  return out;
}

interface TotalsLine {
  minutes: number;
  volumes: number[];
  sets: number | null;
}

function parseTotalsLine(line: string): TotalsLine | null {
  if (!/min/i.test(line)) return null;
  const minutes = parseMinutes(line);
  if (minutes === null) return null;
  const after = line.slice(line.toLowerCase().indexOf('min') + 3);
  const vol = /([0-9][0-9,.\s]*)\s*k[g9]/i.exec(after);
  if (!vol) return null;
  const rest = after.slice((vol.index ?? 0) + vol[0].length);
  const sets = /(\d{1,3})/.exec(rest);
  return { minutes, volumes: volumeCandidates(vol[1]), sets: sets ? Number(sets[1]) : null };
}

interface RowData {
  set: Omit<HevySet, 'setNo'>;
  cardio?: { km?: number; seconds?: number };
}

/** A set row's data, by shape. Returns null when the text does not look like a set. */
function parseRowData(rest: string): RowData | null {
  const text = rest.trim();
  if (!text) return null;

  // Distance & duration: "1 km - 0s", "2.5 km - 20min", "tkm-Os".
  const dist = /^([0-9OolIit.,]+)\s*km\s*[-–—=~]?\s*(.*)$/i.exec(text);
  if (dist) {
    const d = fixDigits(dist[1]);
    const km = Number(d.value.replace(',', '.'));
    if (!Number.isFinite(km)) return null;
    const dur = parseDurationSeconds(dist[2].replace(/\b[Oo]s\b/, '0s'));
    return { set: { loadKg: null, unsure: d.slipped ? 'distance read from a slip' : undefined }, cardio: { km, seconds: dur ?? 0 } };
  }

  // Weight & reps: "100 kg x 10", "7.5 kg x 12", "100kgx 21", "75kgx2".
  const wr = /^([0-9OolIiSs.,]+)\s*k[g9]?\s*[x×X*]\s*([0-9OolIiSs]+)\s*$/.exec(text);
  if (wr) {
    const w = fixDigits(wr[1]);
    const r = fixDigits(wr[2]);
    const loadKg = Number(w.value.replace(',', '.'));
    const reps = Number(r.value);
    if (!Number.isFinite(loadKg) || !Number.isFinite(reps)) return null;
    return { set: { loadKg, reps, unsure: w.slipped || r.slipped ? 'a letter read as a digit' : undefined } };
  }

  // Time: "00:18" or "1:05".
  const t = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (t) return { set: { loadKg: null, seconds: Number(t[1]) * 60 + Number(t[2]) } };

  // Duration: "30s", "1min 5s".
  if (/^\d+\s*(?:h|min|s)\b(?:\s*\d+\s*(?:min|s)\b)*$/.test(text)) {
    const s = parseDurationSeconds(text);
    if (s !== null) return { set: { loadKg: null, seconds: s } };
  }

  // Routine rows: "70 20" (kg reps) or "12" (reps).
  const two = /^([0-9OolIi.,]+)\s+([0-9OolIi]+)$/.exec(text);
  if (two) {
    const w = fixDigits(two[1]);
    const r = fixDigits(two[2]);
    const loadKg = Number(w.value.replace(',', '.'));
    const reps = Number(r.value);
    if (!Number.isFinite(loadKg) || !Number.isFinite(reps)) return null;
    return { set: { loadKg, reps, unsure: w.slipped || r.slipped ? 'a letter read as a digit' : undefined } };
  }
  const one = /^([0-9OolIi]{1,3})$/.exec(text);
  if (one) {
    const r = fixDigits(one[1]);
    return { set: { loadKg: null, reps: Number(r.value), unsure: r.slipped ? 'a letter read as a digit' : undefined } };
  }
  return null;
}

function isHeaderLine(line: string): boolean {
  const l = line.trim();
  if (/^s[eo]t\b/i.test(l) && (hasWord(l, 'reps', 2) || hasWord(l, 'weight', 2) || hasWord(l, 'duration', 2) || hasWord(l, 'distance', 2) || hasWord(l, 'time', 1) || hasWord(l, 'kg', 1))) return true;
  return false;
}

/** Lines that are never an exercise name. */
function isNoise(line: string): boolean {
  const l = line.trim();
  if (!/[A-Za-z]{3}/.test(l)) return true;
  if (/^(show (less|more)|muscle split|edit workout|edit routine|start routine|no data yet|evening workout|morning workout|afternoon workout|lunch workout|night workout|workout detail|workout|routine|exercises|created by|volume|time|sets|reps|duration)\b/i.test(l)) return true;
  if (hasWord(l, 'workout', 1) && hasWord(l, 'edit', 1)) return true;
  if (/\d+\s*%/.test(l)) return true;
  return false;
}

/** Strips the little icon the OCR reads in front of a name: "€) Chest Press", "(Ty) Lat Pulldown", "q@) Triceps". */
function cleanName(line: string): string {
  let l = line.replace(/\s+/g, ' ').trim().replace(/^[^A-Za-z(]*/, '');
  for (;;) {
    const sp = l.indexOf(' ');
    if (sp < 0) break;
    const tok = l.slice(0, sp);
    const junk = (/[^A-Za-z]/.test(tok) && tok.length <= 4 && /[)\]@*]/.test(tok + ' ')) || /^[A-Za-z]$/.test(tok) || /^[a-z]{2}$/.test(tok) || /^\([A-Za-z]{1,3}$/.test(tok);
    if (!junk) break;
    l = l.slice(sp + 1).replace(/^[^A-Za-z(]*/, '');
  }
  const open = (l.match(/\(/g) ?? []).length;
  const close = (l.match(/\)/g) ?? []).length;
  if (open > close) l += ')';
  return l.trim();
}

function isBottomBar(line: string): boolean {
  return hasWord(line, 'profile', 2) || (hasWord(line, 'home', 1) && hasWord(line, 'workout', 2));
}

function cardioKind(name: string): HevyCardio['kind'] {
  const n = name.toLowerCase();
  if (n.includes('treadmill')) return 'treadmill';
  if (n.includes('walk')) return 'walk';
  if (n.includes('run') || n.includes('jog')) return 'run';
  if (n.includes('cycl') || n.includes('bike')) return 'cycle';
  if (n.includes('elliptical') || n.includes('cross')) return 'cross-trainer';
  return 'other';
}

/** Parse one screenshot's text. */
export function parseHevyText(text: string): HevyWorkout {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const out: HevyWorkout = { kind: 'workout', date: null, startTime: null, totals: {}, exercises: [], cardio: [], warnings: [] };
  let volumeCandidatesList: number[] = [];

  const head = lines.slice(0, 12);
  const routineAt = head.findIndex((l) => hasWord(l, 'routine', 1) && !/\d{2}/.test(l));
  const createdAt = head.findIndex((l) => /created|sted by|cr\w+ by\b/i.test(l));
  if (routineAt >= 0 || createdAt >= 0) {
    out.kind = 'routine';
    const ti = createdAt > 0 ? createdAt - 1 : routineAt + 1;
    if (ti >= 0 && ti !== routineAt && head[ti] && !isHeaderLine(head[ti])) out.title = head[ti];
  }

  let pending: string | null = null;
  let pendingRows = 0;
  let current: HevyExercise | null = null;

  for (const line of lines) {
    if (isBottomBar(line) && out.exercises.length + out.cardio.length > 0) break;
    if (out.date === null && out.kind === 'workout') {
      const d = parseDateLine(line);
      if (d) {
        out.date = d.date;
        out.startTime = d.time;
        continue;
      }
    }
    if (out.kind === 'workout' && out.minutes === undefined) {
      const tot = parseTotalsLine(line);
      if (tot) {
        out.minutes = tot.minutes;
        volumeCandidatesList = tot.volumes;
        if (tot.volumes.length) out.totals.volumeKg = tot.volumes[0];
        if (tot.sets !== null) out.totals.sets = tot.sets;
        continue;
      }
    }
    if (isHeaderLine(line)) continue;

    let ranTogether = false;
    let row = /^(\d{1,2})[°.:'`,]*\s+(.+)$/.exec(line);
    // The space after the set number can be lost: "17.5kgx 12" is set 1, 7.5 kg. Only when the digits start with the number expected next.
    if ((!row || !parseRowData(row[2])) && pending !== null) {
      const expected = String((out.exercises.find((e) => e.name === pending)?.sets.length ?? 0) + 1);
      const j = /^(\d{1,2})(\d[0-9.]*\s*(?:k[g9]\s*[x×X*]\s*\d+|s))\s*$/.exec(line);
      if (j && j[1] === expected && parseRowData(j[2])) (row = [line, j[1], j[2]] as unknown as RegExpExecArray), (ranTogether = true);
      else if (j && expected.length === 1 && j[1][0] === expected && /^\d+\s*k[g9]/.test(line.slice(1)) && parseRowData(line.slice(1))) (row = [line, expected, line.slice(1)] as unknown as RegExpExecArray), (ranTogether = true);
    }
    if (row && pending !== null) {
      const data = parseRowData(row[2]);
      if (data && ranTogether) data.set.unsure = data.set.unsure ?? 'the set number and weight ran together';
      if (data) {
        if (data.cardio) {
          const nm: string = pending;
          let c = out.cardio.find((x) => x.name === nm);
          if (!c || pendingRows === 0) {
            c = { kind: cardioKind(nm), name: nm };
            out.cardio.push(c);
          }
          if (data.cardio.km !== undefined) c.km = (c.km ?? 0) + data.cardio.km;
          if (data.cardio.seconds !== undefined) c.minutes = Math.round(((c.minutes ?? 0) + data.cardio.seconds / 60) * 100) / 100;
          pendingRows++;
          current = null;
          continue;
        }
        if (!current || current.name !== pending || pendingRows === 0) {
          // A name repeated at the top of a later screenshot continues the same exercise.
          const nm: string = pending;
          current = out.exercises.find((e) => e.name === nm) ?? { name: nm, sets: [] };
          if (!out.exercises.includes(current)) out.exercises.push(current);
        }
        const setNo = Number(row[1]);
        if (!current.sets.some((s) => s.setNo === setNo)) current.sets.push({ setNo, ...data.set });
        pendingRows++;
        continue;
      }
    }

    if (isNoise(line)) continue;
    const name = cleanName(line);
    if (!/[A-Za-z]{3}/.test(name)) continue;
    // "(Cable)" on its own line continues the name above it.
    if (pending !== null && pendingRows === 0 && /^\([A-Za-z ]{3,}\)?$/.test(name)) {
      pending = `${pending} ${name}`;
      continue;
    }
    pending = name;
    pendingRows = 0;
  }

  for (const e of out.exercises) e.sets.sort((a, b) => a.setNo - b.setNo);

  if (out.kind === 'workout') {
    repairWithTotals(out, volumeCandidatesList);
    // Several readings of the printed volume: keep the one the sets add up to.
    const hit = volumeCandidatesList.find((t) => Math.abs(volumeOf(out) - t) < 0.05);
    if (hit !== undefined) out.totals.volumeKg = hit;
  }
  else flagDigitDrops(out);
  const check = checkTotals(out);
  if (!check.ok) out.warnings.push(...check.problems);
  return out;
}

export function liftingSetCount(w: HevyWorkout): number {
  return w.exercises.reduce((n, e) => n + e.sets.length, 0);
}

/** Σ kg × reps over sets with both. */
export function volumeOf(w: HevyWorkout): number {
  let v = 0;
  for (const e of w.exercises) for (const s of e.sets) if (s.loadKg && s.reps) v += s.loadKg * s.reps;
  return Math.round(v * 100) / 100;
}

export interface TotalsCheck {
  ok: boolean;
  /** Plain-word problems for the check screen. */
  problems: string[];
  sets: { read: number; hevy?: number };
  volume: { read: number; hevy?: number };
}

function fmtKg(n: number): string {
  return n.toLocaleString('en-GB', { maximumFractionDigits: 2 });
}

/** Compares what was read with Hevy's own set count and volume, where the page printed them. */
export function checkTotals(w: HevyWorkout): TotalsCheck {
  const read = liftingSetCount(w) + w.cardio.length;
  const vol = volumeOf(w);
  const problems: string[] = [];
  const hevySets = w.totals.sets;
  const hevyVol = w.totals.volumeKg;
  if (hevySets !== undefined && hevySets !== read) {
    problems.push(`Hevy counts ${hevySets} sets but ${read} were read. A row may be missing.`);
  }
  if (hevyVol !== undefined && Math.abs(hevyVol - vol) >= 0.05) {
    problems.push(`Hevy's volume is ${fmtKg(hevyVol)} kg but the sets add up to ${fmtKg(vol)} kg. A weight or reps may be misread.`);
  }
  return { ok: problems.length === 0, problems, sets: { read, hevy: hevySets }, volume: { read: vol, hevy: hevyVol } };
}

/** Different readings of a number whose digits the OCR may have dropped. */
function numberAlternatives(n: number): number[] {
  const s = String(n);
  const alts: number[] = [];
  if (!s.includes('.') && s.length >= 2) alts.push(Number(`${s.slice(0, -1)}.${s.slice(-1)}`)); // 75 -> 7.5
  if (!s.includes('.') && s.length <= 2) alts.push(Number(`1${s}`)); // 5 -> 15
  if (!s.includes('.') && s.length <= 2) alts.push(Number(`${s}0`)); // 10 -> 100
  return [...new Set(alts)].filter((a) => a !== n && a > 0);
}

interface Option {
  apply: () => void;
  undo: () => void;
  mark: HevySet[];
  note: string;
}

/**
 * When Hevy's volume is printed and the sets do not add up to it, tries the smallest set of
 * digit repairs (a lost decimal point, a lost leading 1 or trailing 0) that makes them add up
 * exactly. Applied only when exactly one smallest repair does it; each repaired row is marked.
 */
function repairWithTotals(w: HevyWorkout, targets: number[]): void {
  if (!targets.length) return;
  const matches = () => targets.some((t) => Math.abs(volumeOf(w) - t) < 0.05);
  if (matches()) return;

  const units: Option[][] = [];
  for (const e of w.exercises) {
    const byWeight = new Map<number, HevySet[]>();
    for (const s of e.sets) if (s.loadKg) byWeight.set(s.loadKg, [...(byWeight.get(s.loadKg) ?? []), s]);
    for (const [kg, sets] of byWeight) {
      units.push(
        numberAlternatives(kg).map((alt) => ({
          apply: () => sets.forEach((s) => (s.loadKg = alt)),
          undo: () => sets.forEach((s) => (s.loadKg = kg)),
          mark: sets,
          note: `${kg} kg changed to ${alt} kg so the volume matches Hevy`,
        })),
      );
    }
    for (const s of e.sets) {
      if (!s.reps) continue;
      const reps = s.reps;
      units.push(
        numberAlternatives(reps)
          .filter((a) => Number.isInteger(a))
          .map((alt) => ({
            apply: () => void (s.reps = alt),
            undo: () => void (s.reps = reps),
            mark: [s],
            note: `${reps} reps changed to ${alt} so the volume matches Hevy`,
          })),
      );
    }
  }
  const live = units.filter((u) => u.length);
  const solutions: { unit: number; opt: number }[][] = [];

  const search = (depth: number, start: number, chosen: { unit: number; opt: number }[]) => {
    if (chosen.length === depth) {
      if (matches()) solutions.push([...chosen]);
      return;
    }
    for (let i = start; i < live.length; i++) {
      for (let o = 0; o < live[i].length; o++) {
        live[i][o].apply();
        chosen.push({ unit: i, opt: o });
        search(depth, i + 1, chosen);
        chosen.pop();
        live[i][o].undo();
      }
    }
  };
  for (let depth = 1; depth <= 3 && solutions.length === 0; depth++) search(depth, 0, []);
  if (solutions.length !== 1) return;

  for (const { unit, opt } of solutions[0]) {
    const o = live[unit][opt];
    o.apply();
    for (const s of o.mark) s.unsure = o.note;
  }
}

/** Without totals to check against (a routine), flags a weight that looks like another set's weight with a digit dropped. */
function flagDigitDrops(w: HevyWorkout): void {
  for (const e of w.exercises) {
    const weights = e.sets.map((s) => s.loadKg).filter((k): k is number => !!k);
    for (const s of e.sets) {
      if (!s.loadKg) continue;
      const str = String(s.loadKg);
      const other = weights.find((o) => o !== s.loadKg && String(o).length === str.length + 1 && (String(o).endsWith(str) || String(o).startsWith(str)));
      if (other !== undefined) s.unsure = s.unsure ?? `${str} kg may be ${other} kg with a digit missing`;
    }
  }
}

/** Joins several screenshots of one long workout: a name repeated at the top continues it; a set number already read is skipped. */
export function mergeHevyWorkouts(parts: HevyWorkout[]): HevyWorkout {
  if (parts.length === 1) return parts[0];
  const out: HevyWorkout = { kind: parts[0].kind, date: null, startTime: null, totals: {}, exercises: [], cardio: [], warnings: [] };
  for (const p of parts) {
    out.date = out.date ?? p.date;
    out.startTime = out.startTime ?? p.startTime;
    out.minutes = out.minutes ?? p.minutes;
    out.title = out.title ?? p.title;
    if (p.kind === 'workout') out.kind = 'workout';
    out.totals.volumeKg = out.totals.volumeKg ?? p.totals.volumeKg;
    out.totals.sets = out.totals.sets ?? p.totals.sets;
    for (const e of p.exercises) {
      const same = out.exercises.find((x) => x.name === e.name);
      if (same) {
        for (const s of e.sets) if (!same.sets.some((x) => x.setNo === s.setNo)) same.sets.push(s);
        same.sets.sort((a, b) => a.setNo - b.setNo);
      } else out.exercises.push({ name: e.name, sets: [...e.sets] });
    }
    for (const c of p.cardio) if (!out.cardio.some((x) => x.name === c.name && x.km === c.km && x.minutes === c.minutes)) out.cardio.push(c);
  }
  const check = checkTotals(out);
  if (!check.ok) out.warnings.push(...check.problems);
  return out;
}
