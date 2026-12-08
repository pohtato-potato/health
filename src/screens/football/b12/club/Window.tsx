import type { CSSProperties, ReactNode } from 'react';
import { sponsorMarkGroup } from '../../../../football/art/sponsorMark';
import { logoArtId } from '../../../../football/art/tonightArt';
import { kitVars } from '../../../../football/look/colours';
import { Painting } from '../../../../ui/Painting';
import { CrestPlate, Shirt } from '../Parts';

/** The transfer-window board (board 12): the loan market's figures, lead cards, club rows and sponsor rows. */

/** A sponsor's mark on a round night plate, like a crest. The brand's name always sits beside it in words. */
export function SponsorMark({ brand, size }: { brand: string; size: 30 | 46 | 58 | 84 }) {
  const svg = `<svg class="fb-sponsor-mark" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${sponsorMarkGroup(brand, '#fff6d6', 50, 50, 34)}</svg>`;
  const plate = `b12-plate crest-ground b12-p${size}`;
  const drawn = <span dangerouslySetInnerHTML={{ __html: svg }} />;
  const logo = logoArtId(brand);
  return <span className={plate}>{logo ? <Painting id={logo} alt="" className="b12-sp-logo" eager fallback={drawn} /> : drawn}</span>;
}

/** Two figures side by side on one dark plate. */
export function Board({ items }: { items: { label: string; value: ReactNode; under?: ReactNode }[] }) {
  return (
    <section className="b12-mk-board" aria-label="The market">
      {items.map((x) => (
        <div key={x.label}>
          <span>{x.label}</span>
          <b>{x.value}</b>
          {x.under ? <small>{x.under}</small> : null}
        </div>
      ))}
    </section>
  );
}

export type Badge = { kind: 'club'; id: string } | { kind: 'free' } | { kind: 'brabo' };

/** The left panel of a card: the club's colour with its crest, or a shirt (neutral for a free agent, Brabo's for a prospect). */
export function LeadSide({ badge }: { badge: Badge }) {
  const id = badge.kind === 'club' ? badge.id : 'brabo';
  const style: CSSProperties = badge.kind === 'free' ? { '--k': '#3a3f5c', '--t': '#9aa0b4', '--i': '#ffffff' } as CSSProperties : kitVars(id);
  return (
    <div className="b12-mk-side" style={style}>
      {badge.kind === 'club' ? <CrestPlate id={badge.id} size={58} />
        : badge.kind === 'free' ? <Shirt id="brabo" size={58} colour="#9aa0b4" />
        : <Shirt id="brabo" size={58} />}
    </div>
  );
}

/** A lead: its colour panel, the name large, its facts, and under them the strip and the button. */
export function LeadCard({ badge, name, sub, fig, figWord, fee, bar, status, extra, children }: {
  badge: Badge; name: string; sub: ReactNode; fig: ReactNode; figWord: string; fee?: ReactNode; bar?: ReactNode;
  status?: ReactNode; extra?: ReactNode; children?: ReactNode;
}) {
  return (
    <article className="b12-mk-card">
      <LeadSide badge={badge} />
      <div className="b12-mk-body">
        <h3 className="b12-mk-name">{name}</h3>
        <p className="b12-mk-sub">{sub}</p>
        <p className="b12-mk-rate"><b>{fig}</b><span>{figWord}</span>{fee ? <em>{fee}</em> : null}</p>
        {bar}
      </div>
      {status ? <div className="b12-mk-strip">{status}</div> : null}
      {extra ? <p className="b12-mk-extra">{extra}</p> : null}
      {children}
    </article>
  );
}
