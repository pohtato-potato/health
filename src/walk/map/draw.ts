/**
 * The walk's map: two drawings on top of each other. The land is moved by its viewBox; the marks are placed in
 * screen pixels, so names and symbols never shrink. It draws itself, outside React, so that dragging stays smooth.
 * Everything here is what's on screen (which day, where it's looking): none of it is saved.
 */
import { chapterAt, FINAL_KM } from '../../domain/walk';
import { REGIONS } from '../geo';
import { pointAtKm, trailLegs } from '../mapView';
import { CITY_LIST, PLACES, STATE_KM, chapterCities, daysToSunday, roadBetween, type WalkDays } from './model';
import { KIND_PATHS, type PlaceKind } from './kinds';

export type Level = 'near' | 'road' | 'india';
export const LEVELS: [Level, string][] = [
  ['near', 'Near you'],
  ['road', 'This road'],
  ['india', 'All India'],
];

export interface Pick {
  type: 'place' | 'city' | 'state';
  id: string;
}

export interface MapInput {
  walk: WalkDays;
  /** The day being looked back at; null is today. */
  day: number | null;
  pick: Pick | null;
  usualKm: number;
}

export interface MapEvents {
  onPick(p: Pick | null): void;
  onLevel(l: Level): void;
  /** Whether the lantern has been dragged away from where the map keeps it. */
  onOff(off: boolean): void;
}

interface View {
  cx: number;
  cy: number;
  /** Screen pixels per map unit. */
  u: number;
}

/** Road km in one unit of the map, roughly: used only to space the day cuts. */
const KM_PER_UNIT = 12.4;
const NS = 'http://www.w3.org/2000/svg';
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Box = [number, number, number, number];
const boxOf = (d: string): Box => {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const xs = n.filter((_, i) => !(i % 2));
  const ys = n.filter((_, i) => i % 2);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const INDIA = REGIONS.india;
const LAND = boxOf(INDIA.outline);
const STATE_BOXES = (INDIA.states ?? []).map((s) => {
  const b = boxOf(s.path);
  return { name: s.name, x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, size: Math.max(b[2] - b[0], b[3] - b[1]) };
});

const pathOf = (pts: [number, number][]) => 'M' + pts.map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L');
const road = (a: number, b: number) => (b > a ? pathOf(roadBetween(a, b)) : '');

function svg<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number> = {}, html?: string): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag) as SVGElementTagNameMap[K];
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (html !== undefined) e.innerHTML = html;
  parent.append(e);
  return e;
}

const glyph = (k: PlaceKind) =>
  `<g transform="translate(-10 -10)"><svg class="glyph" width="20" height="20" viewBox="0 0 92 90" fill="none" stroke="currentColor" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">${KIND_PATHS[k]}</svg></g>`;

interface Name {
  t: SVGTextElement;
  spans: SVGTSpanElement[];
  side: number;
  width: number;
}

interface Mark {
  type: 'place' | 'city';
  id: string;
  name: string;
  km: number;
  xy: [number, number];
  g: SVGGElement;
  lb: Name;
  px: number;
  py: number;
  mode: 'off' | 'big' | 'city' | 'dot';
}

type Rect = [number, number, number, number];
type Taken = [number, number, number, number, string];

export interface MapHandle {
  update(input: MapInput): void;
  /** Glide to a level's own framing. */
  go(level: Level): void;
  zoom(factor: number): void;
  /** Back to the lantern. */
  recentre(): void;
  destroy(): void;
}

/**
 * `el` is the map's box: it holds `.wm-geo` and `.wm-top` (empty SVGs), `.wm-halo`, and the controls React puts on
 * top, which names and marks keep clear of. `full` is the map page: it pans up and down under a finger too.
 */
export function createMap(el: HTMLElement, opts: { full: boolean; level: Level }, events: MapEvents): MapHandle {
  const geo = el.querySelector<SVGSVGElement>('.wm-geo')!;
  const top = el.querySelector<SVGSVGElement>('.wm-top')!;
  const halo = el.querySelector<HTMLElement>('.wm-halo')!;
  const uid = opts.full ? 'wmf' : 'wmh';
  let input: MapInput | undefined;
  let level = opts.level;
  /** null is the level's own framing; otherwise where the person left it. */
  let view: View | null = null;
  let gliding: View | null = null;
  let raf = 0;
  let w = el.clientWidth;
  let h = el.clientHeight;
  let off = false;
  let taken: Rect[] = [];
  let nextId: string | undefined;

  geo.innerHTML = `<defs>
<radialGradient id="${uid}-lit"><stop offset="0" class="s-lit0"/><stop offset=".09" class="s-lit1"/><stop offset=".2" class="s-lit2"/><stop offset=".45" class="s-lit3"/><stop offset="1" class="s-lit4"/></radialGradient>
<radialGradient id="${uid}-in"><stop offset="0" class="s-in0"/><stop offset=".65" class="s-in1"/><stop offset="1" class="s-in2"/></radialGradient>
<clipPath id="${uid}-clip"><path d="${INDIA.outline}"/></clipPath></defs>
<path class="land" d="${INDIA.outline}"/>
<g clip-path="url(#${uid}-clip)"><circle class="wm-light" fill="url(#${uid}-lit)"/></g>
<path class="arc a2"/><path class="arc a1"/><path class="ahead"/><path class="trail-glow"/><g class="days"></g><path class="tonight-glow"/><path class="tonight"/><path class="sea"/>`;
  const land = geo.querySelector('.land')!;
  const states = (INDIA.states ?? []).map((s) => {
    const p = svg(geo, 'path', { class: 'stt', d: s.path });
    return { name: s.name, p };
  });
  // Under the light and the road, over the land.
  land.after(...states.map((s) => s.p));
  const daysG = geo.querySelector('.days')!;
  const q = (c: string) => geo.querySelector<SVGElement>(c)!;
  const light = q('.wm-light');

  top.textContent = '';
  const cutsG = svg(top, 'g');
  const ends = [svg(top, 'circle', { class: 'end', r: 5 }), svg(top, 'circle', { class: 'end', r: 5 })];
  const marksG = svg(top, 'g');
  const me = svg(top, 'g', { class: 'wm-me' }, '<circle r="10"/>');
  const namesG = svg(top, 'g');
  const name = (text: string, cls: string): Name => {
    const t = svg(namesG, 'text', { class: `lb ${cls}` });
    const parts = text.split(/(?<=[ -])/);
    let lines = [text];
    if (text.length > 17 && parts.length > 1) {
      const gap = (i: number) => Math.abs(parts.slice(0, i).join('').length - text.length / 2);
      const cut = parts.map((_, i) => i).slice(1).sort((a, b) => gap(a) - gap(b))[0];
      lines = [parts.slice(0, cut).join(''), parts.slice(cut).join('')];
    }
    const spans = lines.map((l, i) => {
      const s = svg(t, 'tspan', { dy: i ? 18 : 0 });
      s.textContent = l;
      return s;
    });
    t.style.display = 'none';
    return { t, spans, side: 0, width: 0 };
  };

  const marks: Mark[] = [];
  const addMark = (m: Pick2, kind: PlaceKind) => {
    const g = svg(
      marksG,
      'g',
      { class: `mk ${m.type}` },
      m.type === 'place' ? `<circle class="pulse" r="17"/><circle class="disc" r="15"/>${glyph(kind)}<circle class="dot" r="4"/>` : '<rect x="-5.5" y="-5.5" width="11" height="11" rx="2.5" transform="rotate(45)"/>',
    );
    marks.push({ ...m, xy: pointAtKm(m.km), g, lb: name(m.name, m.type), px: 0, py: 0, mode: 'off' });
  };
  type Pick2 = { type: 'place' | 'city'; id: string; name: string; km: number };
  for (const p of PLACES) addMark({ type: 'place', id: p.id, name: p.name, km: p.km }, p.kind);
  let cityTo = -1;
  /** Cities of the chapters walked into, added as the walk gets there. */
  const addCities = (km: number) => {
    const end = chapterAt(km).end;
    for (const c of CITY_LIST) if (c.km > cityTo && c.km <= end) addMark({ type: 'city', id: c.id, name: c.name, km: c.km }, 'city');
    cityTo = Math.max(cityTo, end);
  };
  const you = name('You', 'you');
  const tom = { xy: null as [number, number] | null, lb: name('Tomorrow', 'soon') };
  const sun = { xy: null as [number, number] | null, lb: name('By Sunday', 'soon') };
  let cuts: SVGLineElement[] = [];
  let dayPaths: SVGPathElement[] = [];

  const lastDay = () => input!.day ?? input!.walk.dates.length - 1;
  const viewKm = () => (input!.day === null ? input!.walk.km : input!.walk.total[input!.day]);

  // ---- framing ----
  const lean = () => (w < 340 ? 0.11 : 0.06);
  function framing(lv: Level): View {
    // The numbers sit low on the right, so the road is kept a little left of centre.
    const head = opts.full ? 58 : 112;
    if (lv === 'near') {
      const [x, y] = pointAtKm(viewKm());
      const u = w / 9;
      return { cx: x + (w * lean()) / u, cy: y + (h * 0.06) / u, u };
    }
    if (lv === 'road') {
      const p = chapterCities(viewKm()).map((c) => pointAtKm(c.km));
      const xs = p.map((v) => v[0]);
      const ys = p.map((v) => v[1]);
      const y0 = Math.min(...ys);
      const u = Math.min((h - head - 54) / Math.max(1, Math.max(...ys) - y0), (w * 0.5) / Math.max(1, Math.max(...xs) - Math.min(...xs)));
      return { cx: (Math.min(...xs) + Math.max(...xs)) / 2 + (w * 0.12) / u, cy: y0 + (h / 2 - head) / u, u };
    }
    const u = Math.min((w * 0.97) / (LAND[2] - LAND[0]), (h - head - 42) / (LAND[3] - LAND[1]));
    return { cx: (LAND[0] + LAND[2]) / 2, cy: LAND[1] + (h / 2 - head + 10) / u, u };
  }
  const limits = (): [number, number] => [framing('india').u, framing('near').u * 1.6];
  const current = (): View => gliding ?? view ?? framing(level);
  const nearest = (u: number): Level => LEVELS.map(([k]) => [k, Math.abs(Math.log(framing(k).u / u))] as const).sort((a, b) => a[1] - b[1])[0][0];
  const hold = (v: View): View => {
    const [lo, hi] = limits();
    return { cx: clamp(v.cx, LAND[0], LAND[2]), cy: clamp(v.cy, LAND[1], LAND[3]), u: clamp(v.u, lo, hi) };
  };
  const scr = (v: View, x: number, y: number): [number, number] => [(x - v.cx) * v.u + w / 2, (y - v.cy) * v.u + h / 2];
  const setLevel = (l: Level) => {
    if (l === level) return;
    level = l;
    events.onLevel(l);
  };

  /** The person moved it, so it stays where they left it. */
  function move(v: View) {
    cancelAnimationFrame(raf);
    gliding = null;
    view = hold(v);
    setLevel(nearest(view.u));
    paint();
  }
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function glide(to: View, keep: boolean) {
    if (!w || !input) return;
    cancelAnimationFrame(raf);
    const from = current();
    to = hold(to);
    view = keep ? to : null;
    if (calm()) {
      gliding = null;
      paint();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const k = clamp((now - t0) / 800, 0, 1);
      const e = 1 - (1 - k) ** 3;
      const u = from.u * (to.u / from.u) ** e;
      // Move in step with the zoom, so the place aimed at doesn't swing out of sight on the way.
      const r = Math.abs(to.u - from.u) < 1e-6 ? e : (1 / from.u - 1 / u) / (1 / from.u - 1 / to.u);
      gliding = k < 1 ? { cx: from.cx + (to.cx - from.cx) * r, cy: from.cy + (to.cy - from.cy) * r, u } : null;
      paint();
      if (k < 1) raf = requestAnimationFrame(step);
    };
    gliding = from;
    raf = requestAnimationFrame(step);
  }
  function zoomAt(factor: number, px: number, py: number, from = current()): View {
    const [lo, hi] = limits();
    const u = clamp(from.u * factor, lo, hi);
    return { cx: from.cx + (px - w / 2) * (1 / from.u - 1 / u), cy: from.cy + (py - h / 2) * (1 / from.u - 1 / u), u };
  }
  function zoom(factor: number) {
    if (!input) return;
    const v = current();
    const [x, y] = scr(v, ...pointAtKm(viewKm()));
    const seen = x > 0 && x < w && y > 0 && y < h;
    const to = zoomAt(factor, seen ? x : w / 2, seen ? y : h / 2, v);
    glide(to, true);
    setLevel(nearest(to.u));
  }

  // ---- what depends on how far along we are: redrawn when the day or the steps change, not while dragging ----
  function content() {
    const { walk, day, usualKm, pick } = input!;
    const k = viewKm();
    const last = lastDay();
    addCities(walk.km);
    while (dayPaths.length < walk.dates.length) {
      dayPaths.push(svg(daysG, 'path'));
      cuts.push(svg(cutsG, 'line'));
    }
    for (const s of states) {
      s.p.classList.toggle('on', (STATE_KM.get(s.name) ?? Infinity) <= k);
      s.p.classList.toggle('sel', pick?.type === 'state' && pick.id === s.name);
      s.p.style.fill = (STATE_KM.get(s.name) ?? Infinity) <= k ? `url(#${uid}-in)` : '';
    }
    const chapterEnd = chapterAt(k).end;
    q('.ahead').setAttribute('d', road(k, chapterEnd));
    q('.trail-glow').setAttribute('d', road(0, k));
    q('.sea').setAttribute('d', trailLegs(k).filter((l) => l.sea).map((l) => pathOf(l.points)).join(''));
    let a = 0;
    dayPaths.forEach((p, i) => {
      const d = walk.dayKm[i] ?? 0;
      p.setAttribute('d', i < last && d > 0 ? road(a, a + d) : '');
      // Brighter and wider on longer days.
      const b = clamp(d / (usualKm * 1.45), 0, 1);
      p.style.opacity = (0.28 + 0.72 * b * b).toFixed(2);
      p.style.strokeWidth = (2.5 + 4.5 * b).toFixed(1);
      a += d;
    });
    const t = road(Math.max(0, k - (walk.dayKm[last] ?? 0)), k);
    q('.tonight').setAttribute('d', t);
    q('.tonight-glow').setAttribute('d', t);
    const ahead = day === null && k < FINAL_KM;
    const sunday = k + usualKm * daysToSunday(walk.today);
    q('.arc.a1').setAttribute('d', ahead ? road(k, k + usualKm) : '');
    q('.arc.a2').setAttribute('d', ahead ? road(k + usualKm, sunday) : '');
    tom.xy = ahead ? pointAtKm(k + usualKm) : null;
    sun.xy = ahead ? pointAtKm(sunday) : null;
    nextId = PLACES.find((p) => p.km > k)?.id;
    geo.setAttribute('aria-label', `Map of India showing your trail, ${Math.round(k)} km from Delhi.`);
  }

  /** Where the controls are: names and marks keep clear of them. Read once when they change, not on every frame. */
  function measure() {
    const root = el.getBoundingClientRect();
    taken = [...el.querySelectorAll<HTMLElement>('.wm-hd h1, .wm-hd p, .wm-hd .wk-btn, .wm-back, .wm-zoom, .wm-num > div, .wm-card')].flatMap((e) => {
      const r = e.getBoundingClientRect();
      if (!r.width || getComputedStyle(e).visibility === 'hidden') return [];
      if (e.parentElement!.classList.contains('wm-num')) return [[r.left - root.left - 8, r.top - root.top - 6, w, r.bottom - root.top + 4] as Rect];
      return [[r.left - root.left - 4, r.top - root.top - 4, r.right - root.left + 4, r.bottom - root.top + 4] as Rect];
    });
  }

  // ---- what depends on where the map is looking ----
  function paint() {
    if (!w || !h || !input) return;
    const v = current();
    const k = viewKm();
    const u = v.u;
    const { walk, pick } = input;
    geo.setAttribute('viewBox', `${v.cx - w / 2 / u} ${v.cy - h / 2 / u} ${w / u} ${h / u}`);
    top.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const here = pointAtKm(k);
    const [hx, hy] = scr(v, ...here);
    light.setAttribute('cx', String(here[0]));
    light.setAttribute('cy', String(here[1]));
    light.setAttribute('r', String(Math.max(205 / u, 40)));
    geo.style.setProperty('--glow', String(clamp(3.5 / u, 0.2, 1)));
    halo.style.transform = `translate(${hx}px, ${hy}px)`;
    me.setAttribute('transform', `translate(${hx} ${hy})`);

    // Day breaks on the trail: a fine cut between days when there is room, a dark gap where a day was missed.
    const last = lastDay();
    let a = 0;
    cuts.forEach((c, i) => {
      const d = walk.dayKm[i] ?? 0;
      const from = a;
      a += d;
      const missed = !d;
      const show = i > 0 && i <= last && from > 0 && (missed ? u > 5 : (d / KM_PER_UNIT) * u > 9);
      c.style.display = show ? '' : 'none';
      if (!show) return;
      const [x, y] = scr(v, ...pointAtKm(from));
      const o = pointAtKm(Math.max(0, from - 1));
      const n = pointAtKm(from + 1);
      const len = Math.hypot(n[0] - o[0], n[1] - o[1]) || 1;
      const ux = (n[0] - o[0]) / len;
      const uy = (n[1] - o[1]) / len;
      const [dx, dy] = missed ? [ux * 5, uy * 5] : [-uy * 4.5, ux * 4.5];
      c.setAttribute('class', missed ? 'miss' : '');
      c.setAttribute('x1', String(x - dx));
      c.setAttribute('y1', String(y - dy));
      c.setAttribute('x2', String(x + dx));
      c.setAttribute('y2', String(y + dy));
    });

    const boxes: Rect[] = taken.slice();
    const covered = (x: number, y: number, r: number) => boxes.some((c) => x + r > c[0] && x - r < c[2] && y + r > c[1] && y - r < c[3]);
    const chosen = (m: Mark) => pick?.type === m.type && pick.id === m.id;
    // Marks: the next one and the chosen one first, then the closest; whatever has no room becomes a dot.
    const big: [number, number][] = [];
    const small: [number, number][] = [];
    const rank = (m: Mark) => (chosen(m) ? -2e5 : m.id === nextId ? -1e5 : m.type === 'city' ? -5e4 : Math.abs(m.km - k));
    const ranked = [...marks].sort((p, r) => rank(p) - rank(r));
    for (const m of ranked) {
      const [px, py] = scr(v, ...m.xy);
      m.px = px;
      m.py = py;
      const first = m.id === nextId || chosen(m);
      const inside = px > -20 && px < w + 20 && py > -20 && py < h + 20 && (chosen(m) || !covered(px, py, u > 7 ? 14 : 4));
      const room = (l: [number, number][], d: number) => l.every(([bx, by]) => Math.hypot(px - bx, py - by) > d);
      let mode: Mark['mode'] = 'off';
      if (inside) {
        if (m.type === 'city') mode = 'city';
        else if ((u > 7 || first) && ((room(big, 31) && Math.hypot(px - hx, py - hy) > 22) || first)) mode = 'big';
        else if (u > 3 && room(big, 19) && room(small, 9) && Math.hypot(px - hx, py - hy) > 13) mode = 'dot';
      }
      if (mode === 'big' || mode === 'city') big.push([px, py]);
      if (mode === 'dot') small.push([px, py]);
      m.mode = mode;
      m.g.setAttribute('class', `mk ${m.type} ${mode} ${m.km <= k ? 'on' : ''} ${m.id === nextId ? 'next' : ''} ${chosen(m) ? 'sel' : ''}`);
      m.g.setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
    }

    // Names: each tries the sides of its mark until one is free of controls, marks and other names.
    const solid: Taken[] = [[hx - 11, hy - 11, hx + 11, hy + 11, 'you']];
    for (const m of marks) {
      if (m.mode === 'off') continue;
      const r = m.mode === 'big' ? 15 : m.mode === 'city' ? 7 : 3;
      solid.push([m.px - r, m.py - r, m.px + r, m.py + r, m.id]);
    }
    const seen = (x: number, y: number) => x > 0 && x < w && y > 0 && y < h;
    [tom, sun].forEach((l, i) => {
      const c = ends[i];
      const p = l.xy && scr(v, ...l.xy);
      const ok = !!p && u > 9 && !covered(p[0], p[1], 5);
      c.style.display = ok ? '' : 'none';
      if (!ok) return;
      c.setAttribute('cx', String(p[0]));
      c.setAttribute('cy', String(p[1]));
      solid.push([p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4, 'end']);
    });
    const hits = (b: Rect, c: Rect | Taken) => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1];
    const place = (l: Name, x: number, y: number, r: number, own: string, show: boolean) => {
      l.t.style.display = 'none';
      if (!show) return;
      if (!l.width) {
        l.t.style.display = '';
        l.width = Math.max(...l.spans.map((s) => s.getComputedTextLength()));
        l.t.style.display = 'none';
      }
      const tw = l.width;
      const th = 18 * l.spans.length;
      const sides: [number, number, 'start' | 'end' | 'middle'][] = [6, 22].flatMap((d) => {
        const g = r + d;
        const up = y - g - th + 2;
        const down = y + g - 2;
        return [
          [x + g, y - th / 2, 'start'],
          [x - g - tw, y - th / 2, 'end'],
          [x - tw / 2, up, 'middle'],
          [x - tw / 2, down, 'middle'],
          [x + r - tw, down, 'end'],
          [x - r, down, 'start'],
          [x + r - tw, up, 'end'],
          [x - r, up, 'start'],
        ] as [number, number, 'start' | 'end' | 'middle'][];
      });
      for (const i of [l.side, ...sides.keys()]) {
        const [bx, by, anchor] = sides[i];
        const b: Rect = [bx - 3, by - 2, bx + tw + 3, by + th + 2];
        if (b[0] < 5 || b[2] > w - 5 || b[1] < 6 || b[3] > h - (opts.full ? 40 : 32)) continue;
        if (boxes.some((c) => hits(b, c)) || solid.some((c) => c[4] !== own && hits(b, c))) continue;
        boxes.push(b);
        l.side = i;
        const ax = (bx + (anchor === 'start' ? 0 : anchor === 'end' ? tw : tw / 2)).toFixed(1);
        l.t.style.display = '';
        l.t.style.textAnchor = anchor;
        l.t.setAttribute('y', (by + 14).toFixed(1));
        for (const s of l.spans) s.setAttribute('x', ax);
        return;
      }
    };
    place(you, hx, hy, 11, 'you', seen(hx, hy));
    // Then the chosen place, the two stretches of road ahead, and the next place.
    const first = marks.filter((m) => chosen(m) || m.id === nextId).sort((p, r) => Number(chosen(r)) - Number(chosen(p)));
    const named = (m: Mark) => place(m.lb, m.px, m.py, 16, m.id, m.mode !== 'off');
    const soon = () =>
      [tom, sun].forEach((l) => {
        if (!l.xy) {
          l.lb.t.style.display = 'none';
          return;
        }
        const [x, y] = scr(v, ...l.xy);
        place(l.lb, x, y, 5, 'end', u > 9 && seen(x, y));
      });
    if (first[0] && chosen(first[0])) {
      named(first[0]);
      soon();
      first.slice(1).forEach(named);
    } else {
      soon();
      first.forEach(named);
    }
    const tip = (n: string) => n === 'Delhi' || n === 'Kanyakumari';
    marks
      .filter((m) => !first.includes(m))
      .sort((p, r) => Number(r.type === 'city') - Number(p.type === 'city') || Number(tip(r.name)) - Number(tip(p.name)) || Math.abs(p.km - k) - Math.abs(r.km - k))
      .forEach((m) => place(m.lb, m.px, m.py, m.mode === 'big' ? 15 : 8, m.id, m.mode === 'city' || (m.mode === 'big' && u > 14)));

    const nowOff = !!view && Math.hypot(hx - w / 2 + w * lean(), hy - h / 2 + h * 0.06) > 28;
    if (nowOff !== off) {
      off = nowOff;
      events.onOff(off);
    }
  }

  // ---- taps ----
  function tap(px: number, py: number) {
    if (!input) return;
    const v = current();
    const far = level === 'india';
    const found = marks
      .filter((m) => m.mode !== 'off' && (!far || m.id === nextId || input!.pick?.id === m.id))
      .map((m) => [m, Math.hypot(m.px - px, m.py - py)] as const)
      .filter((x) => x[1] <= 26)
      .sort((a, b) => a[1] - b[1])[0];
    if (found) return choose({ type: found[0].type, id: found[0].id }, found[0].xy);
    if (far) {
      const pt = new DOMPoint(v.cx + (px - w / 2) / v.u, v.cy + (py - h / 2) / v.u);
      // The smallest states are too small to hit, so a near miss counts.
      const tiny = STATE_BOXES.filter((t) => t.size * v.u < 30)
        .map((t) => {
          const [x, y] = scr(v, t.x, t.y);
          return [t, Math.hypot(x - px, y - py)] as const;
        })
        .filter((t) => t[1] < 22)
        .sort((a, b) => a[1] - b[1])[0];
      const inside = states.find((s) => s.p.isPointInFill?.(pt))?.name;
      const hit = tiny && (tiny[1] < 11 || !inside) ? tiny[0].name : inside;
      const t = STATE_BOXES.find((x) => x.name === hit);
      if (t) return choose({ type: 'state', id: t.name }, [t.x, t.y]);
    }
    if (input.pick) choose(null);
  }
  function choose(p: Pick | null, xy?: [number, number]) {
    events.onPick(p);
    if (!p || !xy) return;
    const v = current();
    glide({ cx: xy[0], cy: xy[1] + (h * 0.12) / v.u, u: v.u }, true);
  }

  // ---- fingers, mouse and keys ----
  const fingers = new Map<number, [number, number]>();
  let start: { v: View; p: [number, number][] } | null = null;
  let moved = false;
  let two = false;
  const pos = (e: PointerEvent | WheelEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const begin = () => (start = { v: current(), p: [...fingers.values()].map((x) => [...x]) });
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, .wm-card') || e.button) return;
    if (!fingers.size) moved = two = false;
    fingers.set(e.pointerId, pos(e));
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* a pointer that has already gone */
    }
    cancelAnimationFrame(raf);
    if (gliding) {
      view = gliding;
      gliding = null;
    }
    if (fingers.size > 1) two = true;
    begin();
  };
  const drag = (e: PointerEvent) => {
    if (!fingers.has(e.pointerId) || !start) return;
    fingers.set(e.pointerId, pos(e));
    const p = [...fingers.values()];
    if (p.length > 1 && start.p.length > 1) {
      const span = (q: [number, number][]) => Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1;
      const mid = (q: [number, number][]): [number, number] => [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2];
      const a = mid(start.p);
      const b = mid(p);
      const z = zoomAt(span(p) / span(start.p), a[0], a[1], start.v);
      moved = true;
      return move({ cx: z.cx - (b[0] - a[0]) / z.u, cy: z.cy - (b[1] - a[1]) / z.u, u: z.u });
    }
    const dx = p[0][0] - start.p[0][0];
    // On the Walk page a finger moving up or down scrolls the page.
    const dy = e.pointerType === 'touch' && !opts.full ? 0 : p[0][1] - start.p[0][1];
    if (!moved && Math.hypot(dx, dy) < 8) return;
    moved = true;
    el.classList.add('drag');
    move({ cx: start.v.cx - dx / start.v.u, cy: start.v.cy - dy / start.v.u, u: start.v.u });
  };
  const up = (e: PointerEvent) => {
    const at = fingers.get(e.pointerId);
    if (!at) return;
    fingers.delete(e.pointerId);
    el.classList.remove('drag');
    if (fingers.size) {
      begin();
      return;
    }
    if (e.type === 'pointerup' && !moved && !two) tap(...at);
  };
  const wheel = (e: WheelEvent) => {
    // A trackpad pinch; a plain scroll still scrolls the page.
    if (!e.ctrlKey) return;
    e.preventDefault();
    const [x, y] = pos(e);
    move(zoomAt(Math.exp(-e.deltaY * 0.012), x, y));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && input?.pick) return choose(null);
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    const v = current();
    if (d && e.target === el) {
      e.preventDefault();
      move({ cx: v.cx + (d[0] * 56) / v.u, cy: v.cy + (d[1] * 56) / v.u, u: v.u });
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoom(1.6);
    } else if (e.key === '-') {
      e.preventDefault();
      zoom(1 / 1.6);
    }
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', drag);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('keydown', key);

  const resized = () => {
    w = el.clientWidth;
    h = el.clientHeight;
    if (!w || !input) return;
    measure();
    paint();
  };
  const sizes = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(resized);
  sizes?.observe(el);
  let alive = true;
  // Names are measured in the app's own letters, once they're in.
  void document.fonts?.ready.then(() => {
    if (!alive) return;
    for (const n of [you, tom.lb, sun.lb, ...marks.map((m) => m.lb)]) n.width = 0;
    paint();
  });

  return {
    update(next) {
      const dayChanged = input && input.day !== next.day;
      input = next;
      w = el.clientWidth;
      h = el.clientHeight;
      content();
      measure();
      if (dayChanged && w) {
        // Keep the lantern in sight while going back through the days.
        const v = current();
        const [x, y] = scr(v, ...pointAtKm(viewKm()));
        const nx = clamp(x, w * 0.2, w * 0.8);
        const ny = clamp(y, h * 0.28, h * 0.68);
        if (view && (nx !== x || ny !== y)) view = hold({ cx: v.cx + (x - nx) / v.u, cy: v.cy + (y - ny) / v.u, u: v.u });
      }
      paint();
    },
    go(l) {
      if (!input) return;
      level = l;
      glide(framing(l), false);
    },
    zoom,
    recentre() {
      if (!input) return;
      const u = current().u;
      const [x, y] = pointAtKm(viewKm());
      glide(level === 'near' ? framing('near') : { cx: x + (w * lean()) / u, cy: y + (h * 0.06) / u, u }, false);
      el.focus({ preventScroll: true });
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      sizes?.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', drag);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('keydown', key);
      geo.textContent = '';
      top.textContent = '';
    },
  };
}
