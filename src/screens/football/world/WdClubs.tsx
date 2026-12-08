import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { kitVars } from '../../../football/look/colours';
import { hrefFor } from '../../../football/look/linkText';
import { patternCss } from '../../../football/look/patterns';
import { loadWorldClubs, tabAfterKey } from '../../../football/look/worldClubs';
import { OWN } from '../../../football/store/season';
import type { WorldDivision } from '../../../football/world/desk';
import { openOnClick } from '../b12/NameLink';
import { Arrive, CrestPlate } from '../b12/Parts';

/** One sticker: the crest on the club's own shirt pattern, its name on a plate. The whole of it opens the club's page. */
export function Sticker({ club, pale }: { club: { id: string; name: string }; pale: boolean }) {
  const you = club.id === OWN;
  return (
    <li>
      <a className={`b12-stk${you ? ' b12-you' : ''}${pale ? ' b12-pale' : ''}`} href={`${hrefFor({ kind: 'club', id: club.id })}&from=world`} onClick={openOnClick} style={kitVars(club.id)}>
        <span className="b12-stk-bg" style={{ background: patternCss(club.id) } as CSSProperties} aria-hidden="true" />
        <CrestPlate id={club.id} size={58} />
        <span className="b12-stk-n">{club.name}{pale && <small>not played</small>}</span>
      </a>
    </li>
  );
}

/** The clubs of each division as stickers, three across. Clubs Brabo has played are in full colour. */
export function WdClubsView({ divisions, played, braboTier }: { divisions: WorldDivision[]; played?: string[]; braboTier?: number }) {
  const [picked, setPicked] = useState<number | undefined>(undefined);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  if (!divisions.length) return <Arrive><p className="b12-quiet">No season yet. The clubs appear when the first season starts.</p></Arrive>;
  const at = Math.max(0, divisions.findIndex((d) => d.tier === (picked ?? braboTier)));
  const division = divisions[at];
  const met = played && new Set(played);
  const clubs = [...division.clubs.filter((c) => c.id === OWN), ...division.clubs.filter((c) => c.id !== OWN)];
  const count = met ? division.clubs.filter((c) => c.id !== OWN && met.has(c.id)).length : undefined;

  const choose = (next: number) => {
    setPicked(divisions[next].tier);
    tabs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent) => {
    const to = tabAfterKey(e.key, at, divisions.length);
    if (to === undefined) return;
    e.preventDefault();
    choose(to);
  };

  return (
    <Arrive>
      <div className="b12-tabs" role="tablist" aria-label="Divisions" onKeyDown={onKey}>
        {divisions.map((d, i) => (
          <button key={d.tier} type="button" role="tab" id={`b12-div-${d.tier}`} aria-selected={i === at} aria-controls="b12-divpanel"
            tabIndex={i === at ? 0 : -1} ref={(el) => { tabs.current[i] = el; }} className="b12-tab" onClick={() => choose(i)}>
            Div {d.tier}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="b12-divpanel" aria-labelledby={`b12-div-${division.tier}`} className="b12-album">
        <div className="b12-albh">
          <h2>{division.name}</h2>
          <span>{division.clubs.length} clubs{count !== undefined ? ` · you have played ${count}` : ''}</span>
        </div>
        <ul className="b12-list b12-stickers">
          {clubs.map((club) => <Sticker key={club.id} club={club} pale={met !== undefined && club.id !== OWN && !met.has(club.id)} />)}
        </ul>
      </div>
    </Arrive>
  );
}

export function WdClubs() {
  const data = useLiveQuery(loadWorldClubs, []);
  return data ? <WdClubsView divisions={data.divisions} played={data.played} braboTier={data.braboTier} /> : null;
}
