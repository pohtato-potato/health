// Arrival after an automatic conversion, or the record of an earlier placement.
import { ERAS, TECHS } from '../../../football/content/tree';
import { bundleById } from '../../../football/ground';
import { FOUNDING_NAME } from '../../../football/pyramid/redraw';
import { shapeOf } from '../../../football/pyramid/shape';
import { db } from '../../../db/db';
import { useSave } from '../../../football/store/hooks';
import { go } from '../../../router';
import { Action, Hero, Panel, Sect, Title } from '../../../ui/kit/Kit';
import type { FbSave } from '../../../football/store/tables';

const GOLD = '#f2c46d';
const S2 = shapeOf({ world: 2 });

/** /football/redrawn */
export function Redrawn() {
  const save = useSave();
  if (save === undefined) return null;
  if (!save) return <p className="fb-s">Football starts once you found the club.</p>;
  return <Arrived save={save} />;
}

function Arrived({ save }: { save: FbSave }) {
  const r = save.redrawn;
  if (!r) return <p className="fb-s">The club is already in the new world.</p>;
  const g = r.gifts;
  const done = async () => {
    const cur = await db.fbSave.get('save');
    if (cur?.redrawn) await db.fbSave.put({ ...cur, redrawn: { ...cur.redrawn, seen: true } });
    go('/football', undefined, { replace: true });
  };
  return (
    <>
      <Title under={`Season ${save.season} starts in ${S2.name(r.division)}`}>The club has arrived</Title>
      <Hero value={r.division} ink={GOLD} label={S2.name(r.division)} under={`of ${S2.divisions.length} divisions · ${r.vs.length} clubs to meet`} />
      {!r.converted && <>
        <Sect>Given for the stage</Sect>
        <Panel flat>
          <ul className="fb-redrawn-gifts">
            <li>Eras open: {g.eras.map((e) => ERAS.find((x) => x.id === e)?.name ?? e).join(', ')}</li>
            {g.techs.length > 0 && <li>{g.techs.length} {g.techs.length === 1 ? 'idea' : 'ideas'} researched, free: {g.techs.slice(0, 4).map((t) => TECHS.find((x) => x.id === t)?.name ?? t).join(', ')}{g.techs.length > 4 ? ' and more' : ''}</li>}
            {g.buildings.length > 0 && <li>Built at the ground: {g.buildings.map((b) => bundleById(b).name).join(', ')}</li>}
            {g.crest && <li>A new crest step to choose</li>}
            {!g.techs.length && !g.buildings.length && !g.crest && <li>Nothing more: the club had all of it already.</li>}
          </ul>
        </Panel>
      </>}
      {r.founding.p > 0 && <Panel flat>
        <p className="fb-s" style={{ margin: 0 }}>{FOUNDING_NAME}: played {r.founding.p}, won {r.founding.w}, drawn {r.founding.d}, lost {r.founding.l}.{r.converted ? '' : ' In the record book as season 0.'}</p>
      </Panel>}
      <Action wide onClick={() => void done()}>To Tonight</Action>
    </>
  );
}

/** On Tonight, show the placement record until it has been seen. */
export function RedrawnDoor() {
  const save = useSave();
  if (!save) return null;
  if (!save.redrawn || save.redrawn.seen) return null;
  const label = save.redrawn.converted ? 'The club has arrived: see where Brabo start' : 'The club has arrived: see what came with it';
  return (
    <Panel ink={GOLD} onClick={() => go('/football/redrawn')} label={label}>
      <b style={{ font: '600 20px var(--serif)' }}>The club has arrived</b>
      <p className="fb-s" style={{ margin: '4px 0 0' }}>{save.redrawn.converted ? 'Real clubs, eight divisions of twelve. See where Brabo start.' : 'See what the club was given for its stage.'}</p>
    </Panel>
  );
}
