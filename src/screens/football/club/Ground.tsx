// The ground, sealed: only what exists, plus the next project's name and a teasing line.
import type { CSSProperties } from 'react';
import { dayOfLogging } from '../../../domain/dates';
import { buildable, buildDays, buildPrice, buildShortfall, BUILD_QUEUE_LIMIT, daysDone, type BuildState } from '../../../football/build/build';
import { projectById } from '../../../football/content/projects';
import type { ProjectDef } from '../../../football/content/types';
import { neighbourWords } from '../../../football/data/load';
import { BUNDLES, capacityOf, homeGround, isOpen, isShut, kaaiStory, PLACES, type BundleDef, type Need } from '../../../football/ground';
import { euros } from '../../../football/money';
import { moveBuildUp, queueBuild, unqueueBuild } from '../../../football/store/build';
import type { Club } from '../../../football/store/club';
import { on2b } from '../../../football/store/switch2b';
import type { FbBundle } from '../../../football/store/tables';
import { researchedOf } from '../../../football/store/tree';
import { fmtCount } from '../../../football/tree/words';
import { useModel } from '../tree/model';
import { ProjectList } from '../tree/TreeScreens';
import { Action, Panel, Sect } from '../../../ui/kit/Kit';
import { Icon } from '../../../ui/Icon';
import { Painting, paintingUrl } from '../../../ui/Painting';
import { Bar, Note, PanelTop } from './Bits';
import { Kaai, kaaiStage } from './Kaai';

const NEED: Record<Need, string> = {
  steps: 'days at the step goal', training: 'training sessions', sleep: 'nights at the sleep target', protein: 'days at the protein target',
  bedtime: 'nights near your usual bedtime', meds: 'days with every medicine kept', kcal: 'days inside the calorie range', youth: 'days on youth habits', none: '',
};

const STAGE_NAME = ['Works team', 'Town club', 'City club'];
/** The side buildings a bigger stage is drawn with, for the picture of a stage you have not reached. */
const SIDES = ['river-end', 'crane-stand', 'dock-end'];
const STAGE_LINE = ['One stand, two floodlights.', 'A second tier, the café and the club shop either side.', 'A roof, the lit entrance, the quay wall in club purple.'];

const NEED_NAME: Record<Need, string> = { steps: 'Steps', training: 'Training', sleep: 'Sleep', protein: 'Protein', bedtime: 'Bedtime', meds: 'Medicine', kcal: 'Calories', youth: 'Youth', none: '' };
const needsOf = (b: BundleDef, st?: FbBundle) => b.needs.filter((n) => n.what !== 'none').map((n) => ({ what: n.what, have: Math.min(n.count, st?.progress[n.what] ?? 0), count: n.count }));
/** How much of a project is done: needs met over needs in all. */
export function shareOf(b: BundleDef, st?: FbBundle): { met: number; total: number } {
  const ns = needsOf(b, st);
  return { met: ns.reduce((t, n) => t + n.have, 0), total: ns.reduce((t, n) => t + n.count, 0) };
}

/** The ground's head (board 21, g21-ground): while the Kaai Stand is going up, how much is left on it and each need
 * as words; once it stands, how much is built. The built share sits as text beside the drawing. */
export function GroundHead({ focus, st, built }: { focus?: BundleDef; st?: FbBundle; built: number }) {
  if (!focus) return <div className="gh21"><b className="tn">{built}</b><strong>built on the quay</strong><span>Each one is drawn into the Kaai at the top of Club.</span></div>;
  const { met, total } = shareOf(focus, st);
  return (
    <>
      <div className="gh21">
        <b className="tn">{total - met}</b><strong>to go on the {focus.name}</strong>
        <span>{needsOf(focus, st).map((n) => `${NEED_NAME[n.what]} ${n.have} of ${n.count}`).join(' · ')}. {focus.effect.split('. ')[0].replace(/\.?$/, '.')}</span>
      </div>
      <p className="gr21-cap"><span>{focus.name} · {met} of {total}</span><span>{built} built</span></p>
    </>
  );
}

/** Everything built, numbered, each with what it does. */
export function BuiltList({ built, shut }: { built: BundleDef[]; shut: (b: BundleDef) => boolean }) {
  return (
    <ol className="bl21">
      {built.map((b, i) => <li key={b.id} style={{ '--d': `${0.1 + i * 0.05}s` } as CSSProperties}><b>{i + 1}</b><span><strong>{b.name}</strong>{b.effect}{shut(b) ? ' Shut while it’s built.' : ''}</span></li>)}
    </ol>
  );
}

/** The ground (board two, "The ground"; "The Kaai grows with the club"): the Kaai on top, what is being built and what
 * makes each one grow, then how the Kaai grows with the club. */
export function GroundView({ c, onMove }: { c: Club; onMove?: (on: boolean) => void }) {
  const s = c.save;
  const states = new Map((c.bundles ?? []).map((b) => [b.id, b]));
  const done = [...states.values()].filter((b) => b.done).map((b) => b.id);
  const g = { tier: c.stage ?? c.tier, moved: Boolean(s.moved), done, budget: s.budget };
  const open = BUNDLES.filter((b) => isOpen(b, g));
  const sealed = BUNDLES.find((b) => !done.includes(b.id) && !isOpen(b, g));
  const built = BUNDLES.filter((b) => done.includes(b.id));
  /** The one project list, shared with the tree's Projects page. */
  const tree = useModel();
  const builds = on2b(s, c.today ?? dayOfLogging(Date.now())) ? s.builds ?? { queue: [] } : undefined;
  const available = builds ? buildable({ ...g, researched: researchedOf(s) }, states)
    .filter((p) => p.id !== builds.current && !builds.queue.includes(p.id)) : [];
  const building = builds ? available.length : tree ? tree.projectsOpen.filter((p) => !tree.states.get(p.id)?.done).length : open.length;
  const stage = kaaiStage(c.stage ?? c.tier);
  const canMove = !s.moved && done.includes('kaai-stand');
  const standDef = BUNDLES.find((b) => b.id === 'kaai-stand');
  const standUp = done.includes('kaai-stand');
  const sh = standDef ? shareOf(standDef, states.get('kaai-stand')) : { met: 0, total: 0 };
  const standProject = projectById('kaai-stand')!;
  const standShare = builds ? Math.min(1, daysDone(standProject, states.get(standProject.id)) / buildDays(standProject)) : sh.total ? sh.met / sh.total : 0;
  return (
    <div className="k-page">
      {(!builds || standUp) && <GroundHead focus={standUp ? undefined : standDef} st={states.get('kaai-stand')} built={built.length} />}
      <div className="kg-kaai gr21"><Kaai tier={c.stage ?? c.tier} done={done} height={110} site={!s.moved && !standUp} share={standShare} /></div>
      <div className="kg-kaai gr21-rf" aria-hidden="true"><Kaai tier={c.stage ?? c.tier} done={done} height={110} site={!s.moved && !standUp} share={standShare} /></div>
      <span className="k-q">{s.moved ? `${homeGround(true)} · holds ${capacityOf(true, done).toLocaleString('en-GB')}` : `Tenants at ${homeGround(false)}`} · {building} open to build</span>
      <Note>{kaaiStory(done, Boolean(s.moved))}{s.moved ? '' : ` ${neighbourWords('They keep the good dressing room.')}`}</Note>
      {canMove && (s.moveAtBreak
        ? <Panel ink="#8fdcb6" flat><Icon name="check" size={24} color="#8fdcb6" /><span style={{ flex: 1 }}><b>Moving to Kaai 42 at the next break</b></span><Action quiet sm onClick={() => onMove?.(false)}>Stay</Action></Panel>
        : <Action wide onClick={() => onMove?.(true)}>Move to Kaai 42 at the next break</Action>)}
      {s.moved && <Quarter done={done} states={states} />}
      {builds ? <BuildList builds={builds} states={states} available={available} budget={s.budget} /> : tree ? <ProjectList m={tree} /> : (
        <>
          {open.length > 0 && <Sect>Building now</Sect>}
          <div className="kb-rows">{open.map((b) => <Bundle key={b.id} b={b} st={states.get(b.id)} budget={s.budget} />)}</div>
          {sealed && <Panel ink="#a9a7b8"><PanelTop name={`Next · ${sealed.name}`} c="#c4c1cf" right="sealed" /><span className="k-q">“{sealed.tease}”</span></Panel>}
        </>
      )}
      {!builds && <Note>A die on the desk’s project job adds to one of these. Day totals only, never when you logged.</Note>}
      {built.length > 0 && (
        <>
          <Sect>{built.length} built</Sect>
          <BuiltList built={built} shut={(b) => isShut(b, states.get(b.id)?.done, c.today ?? '')} />
        </>
      )}
      <h2 className="k-sect kg-big">How the Kaai grows</h2>
      {([1, 2, 3] as const).map((k) => (
        <div key={k} className={`kg-stage${k === stage ? ' now' : ''}`}>
          <h3 className="k-sect kg-sh">{k === stage ? `Now · ${STAGE_NAME[k - 1]}` : STAGE_NAME[k - 1]}</h3>
          <div className="kg-kaai"><Kaai tier={c.stage ?? c.tier} done={k === stage ? done : k === 1 ? [] : SIDES} stage={k} height={92} /></div>
          <span className="k-q">{STAGE_LINE[k - 1]}</span>
        </div>
      ))}
      <Note>Each building you finish is added to the picture at the top of Club, and each step up in standing redraws it larger.</Note>
    </div>
  );
}

function BuildList({ builds, states, available, budget }: { builds: BuildState; states: Map<string, FbBundle>; available: ProjectDef[]; budget: number }) {
  const current = builds.current ? projectById(builds.current) : undefined;
  const head = projectById(builds.queue[0]);
  const waiting = !current && head ? buildShortfall(head, budget) : 0;
  return (
    <>
      <Sect>Building now</Sect>
      {current ? (
        <Panel ink="#ff9a76">
          <PanelTop name={current.name} c="#ff9a76" right={`${fmtCount(daysDone(current, states.get(current.id)))} of ${buildDays(current)} days`} />
        </Panel>
      ) : <span className="k-q">Nothing under construction.</span>}
      <Sect>Next</Sect>
      {builds.queue.length === 0 && <span className="k-q">No buildings queued.</span>}
      <div className="kb-rows">
        {builds.queue.map((id, i) => {
          const p = projectById(id);
          if (!p) return null;
          return (
            <Panel key={id} ink="#ffd56a">
              <div className="k-row">
                <div className="k-col"><b>{p.name}</b>{i === 0 && waiting > 0 && <span className="k-q">Waiting for {buildPrice(waiting)}</span>}</div>
                <div className="k-row">
                  <button type="button" className="k-act quiet sm" aria-label={`Move ${p.name} up`} disabled={i === 0} onClick={() => void moveBuildUp(id)}>↑</button>
                  <button type="button" className="k-act quiet sm" aria-label={`Remove ${p.name} from the queue`} onClick={() => void unqueueBuild(id)}>✕</button>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
      <Sect>What can be built</Sect>
      {available.length === 0 && <span className="k-q">No other buildings are open.</span>}
      <div className="kb-rows">
        {available.map((p) => {
          const days = buildDays(p);
          return (
            <Panel key={p.id} ink="#ffd56a">
              <PanelTop name={p.name} c="#ffd56a" right={`${buildPrice(p.money)} · ${days} ${days === 1 ? 'day' : 'days'}`} />
              <span>{p.reward}</span>
              <Action sm wide disabled={builds.queue.length >= BUILD_QUEUE_LIMIT} onClick={() => void queueBuild(p.id)}>Build next</Action>
            </Panel>
          );
        })}
      </div>
    </>
  );
}

function Bundle({ b, st, budget }: { b: BundleDef; st?: FbBundle; budget: number }) {
  return (
    <Panel ink="#ff9a76">
      <PanelTop name={b.name} c="#ff9a76" right={`${euros(Math.min(budget, b.money))} of ${euros(b.money)}`} />
      {b.needs.filter((n) => n.what !== 'none').map((n) => {
        const have = st?.progress[n.what] ?? 0;
        return (
          <div key={n.what} className="k-col" style={{ gap: 3 }}>
            <Bar pct={(have / n.count) * 100} c="#ff9a76" label={`${have} of ${n.count}`} />
            <span className="k-q">Grows on {NEED[n.what]} · {have} of {n.count}</span>
          </div>
        );
      })}
      <span>{b.effect}{b.downtime ? ` Shuts for ${b.downtime} days to build.` : ''}</span>
    </Panel>
  );
}

/** Where each place sits on the painted quarter and how far its reveal reaches (board 10, build10.py): percent of the
 * 3:2 plate, radius as percent of its width. */
const SPOT: Record<string, { x: number; y: number; r: number }> = {
  kaai: { x: 49, y: 44, r: 17 }, museum: { x: 50, y: 15, r: 10 }, shop: { x: 23, y: 13, r: 12 }, cafe: { x: 76, y: 14, r: 11 },
  academy: { x: 15, y: 40, r: 12 }, training: { x: 85, y: 41, r: 14 }, ferry: { x: 85, y: 72, r: 10 },
};
/** A soft round hole in the mask: the plate is 3:2, so the height radius is 1.5 times the width one. */
const reveal = (s: { x: number; y: number; r: number }) => `radial-gradient(ellipse ${s.r}% ${+(s.r * 1.5).toFixed(1)}% at ${s.x}% ${s.y}%, #000 60%, transparent 100%)`;

/** The Kaai quarter, top down: built places glow, unbuilt ones are dashed. */
export function Quarter({ done, states }: { done: string[]; states: Map<string, FbBundle> }) {
  const level = (p: string) => BUNDLES.filter((b) => b.place === p && done.includes(b.id)).length;
  const max = (p: string) => BUNDLES.filter((b) => b.place === p).length;
  void states;
  const builtUrl = paintingUrl('fb-quarter-built');
  const masks = PLACES.filter((p) => level(p.id) && SPOT[p.id]).map((p) => reveal(SPOT[p.id])).join(', ');
  const drawn = (
      <svg className="fb-qmap" viewBox="0 0 360 220" aria-hidden="true">
        <path d="M0 176 Q90 162 180 180 T360 172" className="rv" />
        <path d="M0 190 Q90 176 180 194 T360 186" className="rv b" />
        <path d="M20 154 H340" className="rk" />
        {PLACES.map((p, i) => (
          <g key={p.id} transform={`translate(${p.x} ${p.y})`} className={`qp${level(p.id) ? ' on' : ''}`}>
            <rect x="-17" y="-17" width="34" height="34" rx={p.id === 'cafe' || p.id === 'ferry' ? 17 : 6} />
            <text y="6">{i + 1}</text>
          </g>
        ))}
      </svg>
  );
  return (
    <section className="fb-card pu" aria-label="The Kaai quarter">
      <div className="fb-row"><span className="fb-lb">The Kaai quarter</span><span className="fb-s">{PLACES.length} places</span></div>
      <div className="fb-qpaint">
        <Painting id="fb-quarter-base" alt="The Kaai quarter" className="fb-qbase" fallback={drawn} eager />
        {builtUrl && masks && <div className="fb-qbuilt" style={{ backgroundImage: `url(${builtUrl})`, WebkitMaskImage: masks, maskImage: masks }} />}
        {PLACES.map((p, i) => SPOT[p.id] && (
          <span key={p.id} className={`fb-qpin${level(p.id) ? ' on' : ''}`} style={{ left: `${SPOT[p.id].x}%`, top: `${SPOT[p.id].y}%` }}>{i + 1}</span>
        ))}
      </div>
      <ol className="fb-qlist">
        {PLACES.map((p, i) => (
          <li key={p.id} className="fb-row">
            <span><b className="fb-num">{i + 1}</b> {p.name}</span>
            <span className="fb-s">{level(p.id) ? `stage ${level(p.id)} of ${max(p.id)}` : 'not built'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
