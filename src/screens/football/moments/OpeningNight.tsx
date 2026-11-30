// Opening night (board 23, m23-open): the new ground or building in a warm orb, its icon dead centre, then what it does.
import { useState } from 'react';
import { ART } from '../../../art/manifest';
import { Painting } from '../../../ui/Painting';
import { openArtId } from '../../../football/art/tonightArt';
import { bundleById } from '../../../football/ground';
import { projectById } from '../../../football/content/projects';
import { MomentLayer } from './Layer';
import { MomentPage, Orb } from './Orb';

const WARM = '#ffb347';
const BUILDING = <svg viewBox="0 0 24 24" width="72" height="72" fill="none" stroke={WARM} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6" /></svg>;

/** What opened: the move to Kaai 42, a shipped bundle, or a layer 3 stage by its name and reward. */
export function openingOf(id: string): { name: string; effect: string } {
  if (id === 'moving-day') return { name: 'Kaai 42', effect: 'Moving day. The first match at Kaai 42 is a big night, and the groundshare ends.' };
  const b = bundleById(id);
  if (b) return { name: b.name, effect: b.effect };
  const p = projectById(id);
  return { name: p?.name ?? 'A new building', effect: p?.reward ?? 'Built.' };
}

/** The page itself, without the layer it sits in. */
export function OpeningNight({ id, onDone }: { id: string; onDone: () => void }) {
  const b = openingOf(id);
  return (
    <MomentPage colour={WARM} titleId="fb-open-t" title="Opening" sub="night" action="Lights on" onAction={onDone} hero={<Orb colour={WARM} rays={18}>{BUILDING}</Orb>}>
      <p className="mo-name">{b.name}</p>
      <p className="mo-lead">{b.effect}</p>
    </MomentPage>
  );
}

/** The painting for what opened: the building's own, else the night painting; undefined when neither exists. */
export function openingArt(id: string): string | undefined {
  return openArtId(id) ?? ('fb-open-night' in ART ? 'fb-open-night' : undefined);
}

/**
 * Board 15's moment: the painting dim, then lit from four windows by a spreading mask (2.4 s), the name stamping in at
 * 2.2 s and the detail at 2.5 s. "Again" re-mounts the stage (a new key), so every animation truly restarts.
 */
export function PaintedOpening({ id, art, onDone }: { id: string; art: string; onDone: () => void }) {
  const [run, setRun] = useState(0);
  const b = openingOf(id);
  return (
    <main className="po-page" aria-labelledby="fb-open-t">
      <div className="po-stage" key={run}>
        <Painting id={art} className="po-base" eager fallback={<div className="po-orb" aria-hidden="true"><Orb colour={WARM} rays={18}>{BUILDING}</Orb></div>} />
        <Painting id={art} className="po-lit" eager />
        <div className="po-shade" aria-hidden="true" />
        <p className="po-when">Opening night</p>
        <div className="po-words">
          <b className="po-name" id="fb-open-t">{b.name}</b>
          <p className="po-detail">{b.effect}</p>
        </div>
      </div>
      <div className="po-actions">
        <button type="button" className="po-again" onClick={() => setRun((n) => n + 1)}>Again</button>
        <button type="button" className="po-go" onClick={onDone}>Lights on</button>
      </div>
    </main>
  );
}

export function OpeningNightView({ id, onDone }: { id: string; onDone: () => void }) {
  const art = openingArt(id);
  return (
    <MomentLayer role="dialog" aria-modal="true" aria-labelledby="fb-open-t">
      {art ? <PaintedOpening id={id} art={art} onDone={onDone} /> : <OpeningNight id={id} onDone={onDone} />}
    </MomentLayer>
  );
}
