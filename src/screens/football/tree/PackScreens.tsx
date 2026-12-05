// Packs and the album (spec §10, §16). Five items a pack, opened on a tap; album cards in the player frames plus
// Legend; duplicates turn into research; a finished set gives its reward. The running-low notice shows once.
import { useState, type CSSProperties } from 'react';
import { ALBUM_CARDS, ALBUM } from '../../../football/content/album';
import { BOOSTS } from '../../../football/content/packs';
import type { Rarity } from '../../../football/content/types';
import { seeRunningLow } from '../../../football/store/treeActions';
import { albumProgress, collected, POOL_WORD, type PoolId } from '../../../football/tree/packs';
import type { PackItem, TreeUser } from '../../../football/tree/types';
import { RUNNING_LOW } from '../../../football/content/words';
import { useModel, type Model } from './model';
import { PackLoan, loanView } from '../world/WorldScreens';
import { loanById } from '../../../football/globe/loans';
import { Walkout } from './Walkout';
import { Gem, GlassCard, SimpleBack, Viewable, type CardView } from '../../../ui/CardViewer';
import type { AlbumCard, AlbumSet } from '../../../football/content/types';
import { Action, Hero, Panel, Sect } from '../../../ui/kit/Kit';
import { Bar, Note, PanelTop } from '../club/Bits';
import { Icon, type IconName } from '../../../ui/Icon';
import { Painting } from '../../../ui/Painting';
import { albumPainting, cardBack } from '../../../football/art/cardArt';
import { rarityClass } from '../../../football/players/cards';

const RARITY_NAME: Record<Rarity, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', prism: 'Prism', icon: 'Icon', legend: 'Legend' };
/** An album card's face. A painted card shows its painting in its rarity's frame with the tier pill and the title band; the pill and band need 14px
 *  text, so they show only at the viewer (`fill`) or from 100px wide. An unpainted card is the glass card, as before. */
export function AlbumCardFace({ card, size = 72, fill }: { card: AlbumCard; size?: number; fill?: boolean }) {
  const paint = albumPainting(card.id);
  const label = `${card.title}, ${RARITY_NAME[card.rarity]} album card`;
  if (!paint) {
    const glass = <GlassCard ink={RARITY_HUE[card.rarity]} tier={card.rarity}><Gem /></GlassCard>;
    return fill ? glass : <div className="cp-alb-glass" style={{ width: size }}>{glass}</div>;
  }
  return (
    <div className={`k6 ${rarityClass(card.rarity)} cp-paint cp-t-${card.rarity} cp-alb`} style={fill ? undefined : { width: size }} role="img" aria-label={label}>
      <div className="k6in">
        <Painting id={paint} className="cp-img" />
        {(fill || size >= 100) && <span className="cp-tr">{RARITY_NAME[card.rarity]}</span>}
        {(fill || size >= 100) && <div className="cp-nm"><b>{card.title}</b></div>}
      </div>
    </div>
  );
}
/** The painted back of an album card you have not found yet; nothing when there is no back painting. */
function AlbumBack({ id, size = 72 }: { id: string; size?: number }) {
  const back = cardBack(id);
  if (!back) return null;
  return <div className="cp-alb-back" style={{ width: size }} aria-hidden="true"><Painting id={back} className="cp-img" /></div>;
}

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** The running-low notice: once a pool reaches 80–85%, until the pool grows. */
export function RunningLow({ pools }: { pools: PoolId[] }) {
  if (!pools.length) return null;
  const p = pools[0];
  return (
    <Panel ink="#ffad6b">
      <PanelTop name="Running low" c="#ffad6b" />
      <b>{RUNNING_LOW.title.replace('{pool}', POOL_WORD[p])}</b>
      <span className="k-q">{RUNNING_LOW.line.replace('{pool}', POOL_WORD[p])}</span>
      <Action quiet sm onClick={() => void seeRunningLow(p)}>Got it</Action>
    </Panel>
  );
}


const RANK: Rarity[] = ['legend', 'icon', 'prism', 'gold', 'silver', 'bronze'];
/** What the packs have brought (board 20, d20-packs): the last eight new album cards fanned out, the rarest in front,
 * the haul in words, a count per rarity, then the sets you have started. */
export function PackHaul({ user }: { user: TreeUser }) {
  const items = user.opened.flatMap((o) => o.items);
  const fresh = items.filter((it) => it.kind === 'album' && !it.duplicate).map((it) => ALBUM_CARDS.find((c) => c.id === it.id)).filter((c): c is AlbumCard => !!c);
  if (!user.opened.length) return null;
  const fan = fresh.slice(-8).sort((a, b) => RANK.indexOf(b.rarity) - RANK.indexOf(a.rarity));
  const boosts = items.filter((it) => it.kind === 'boost').length;
  const first = user.opened.reduce((d, o) => (o.on < d ? o.on : d), user.opened[0].on);
  const counts = RANK.map((r) => [r, fresh.filter((c) => c.rarity === r).length] as const).filter(([, n]) => n > 0);
  const sets = albumProgress(user).filter((x) => x.have > 0).sort((a, b) => b.have / b.of - a.have / a.of);
  // The others spread round the one in front; an odd number lean a half step so none hides straight behind it.
  const mid = (fan.length - 2) / 2 - ((fan.length - 1) % 2 ? 0.5 : 0);
  return (
    <>
      {fan.length > 0 && (
        <div className="fn20" role="img" aria-label={`${fan.length} album cards fanned out${fan.length ? `, ${fan[fan.length - 1].title} in front` : ''}`}>
          {fan.map((c, i) => (
            <div key={c.id} className={`fn20-c${i === fan.length - 1 ? ' top' : ''}${albumPainting(c.id) ? ' cp-pt' : ''}`} style={{ '--c': RARITY_HUE[c.rarity], '--a': `${i === fan.length - 1 ? 0 : (i - mid) * 9}deg`, '--d': `${0.2 + i * 0.1}s` } as CSSProperties}>
              {albumPainting(c.id) ? <AlbumCardFace card={c} size={96} /> : <><b>{c.title}</b><small>{RARITY_NAME[c.rarity]}</small></>}
            </div>
          ))}
        </div>
      )}
      <div className="pk20"><b>{user.opened.length} {user.opened.length === 1 ? 'pack' : 'packs'} opened</b><span>{fresh.length} album {fresh.length === 1 ? 'card' : 'cards'} and {boosts} {boosts === 1 ? 'boost' : 'boosts'} since {fmtDate(first)}</span></div>
      {counts.length > 0 && <div className="rk20">{counts.map(([r, n]) => <span key={r} style={{ '--c': RARITY_HUE[r] } as CSSProperties}><i aria-hidden="true" />{n} {RARITY_NAME[r].toLowerCase()}</span>)}</div>}
      {sets.length > 0 && (
        <div className="al20">
          {sets.slice(0, 4).map((x) => (
            <div key={x.set.id}><b>{x.set.title}</b><span>{x.have} of {x.of}</span><Bar pct={(x.have / x.of) * 100} c="#ff9ae8" label={`${x.have} of ${x.of}`} /></div>
          ))}
        </div>
      )}
    </>
  );
}

/** An item as the full-screen viewer shows it; nothing for an item that is not there. */
export function itemView(it: PackItem): CardView | null {
  if (it.kind === 'album') {
    const c = ALBUM_CARDS.find((x) => x.id === it.id);
    const set = c && ALBUM.find((s) => s.cards.some((x) => x.id === c.id));
    return c && set ? albumView(c, set.title) : null;
  }
  if (it.kind === 'boost') {
    const b = BOOSTS.find((x) => x.id === it.id);
    if (!b) return null;
    const kick = b.kind === 'kit-trim' ? 'Kit trim' : 'Boost · one match';
    return { face: <GlassCard ink="#8fdcb6" tier="silver"><Gem /></GlassCard>, back: <SimpleBack kicker={kick} title={b.name} lines={[b.text]} />, label: `${kick}: ${b.name}` };
  }
  if (it.kind === 'research') return { face: <GlassCard ink="#ffe27a" tier="bronze"><Gem /></GlassCard>, back: <SimpleBack kicker="Research" title={`+${it.n}`} lines={['Into the bank.']} />, label: `Research, plus ${it.n}` };
  const d = it.kind === 'loan' && it.id ? loanById(it.id) : undefined;
  return d ? loanView(d) : null;
}
export function Item({ it }: { it: PackItem }) {
  if (it.kind === 'album') {
    const c = ALBUM_CARDS.find((x) => x.id === it.id)!;
    const set = ALBUM.find((s) => s.cards.some((x) => x.id === c.id))!;
    return (
      <Viewable view={() => albumView(c, set.title)} className="k-panel kk-item" style={{ ['--ink' as string]: RARITY_HUE[c.rarity] } as CSSProperties}>
        <PanelTop name={`${RARITY_NAME[c.rarity]} · ${set.title}`} c={RARITY_HUE[c.rarity]} />
        <span className="cp-alb-item"><AlbumCardFace card={c} size={72} /></span>
        <b className="t">{c.title}</b>
        <span className="k-q">{c.fact}</span>
        {it.duplicate ? <span className="k-q">Already in the album: <b className="k-num" style={{ fontSize: 18 }}>+{it.n}</b> research</span> : <b style={{ color: '#8fdcb6' }}>New in the album</b>}
      </Viewable>
    );
  }
  if (it.kind === 'boost') {
    const b = BOOSTS.find((x) => x.id === it.id)!;
    const kick = b.kind === 'kit-trim' ? 'Kit trim' : 'Boost · one match';
    return <Viewable view={() => itemView(it)!} className="k-panel kk-item" style={{ ['--ink' as string]: '#8fdcb6' } as CSSProperties}><PanelTop name={kick} c="#8fdcb6" /><b className="t">{b.name}</b><span className="k-q">{b.text}</span></Viewable>;
  }
  if (it.kind === 'research') {
    return <Viewable view={() => itemView(it)!} className="k-panel kk-item" style={{ ['--ink' as string]: '#c2b2ff' } as CSSProperties}><PanelTop name="Research" c="#c2b2ff" /><b className="k-num" style={{ color: '#c2b2ff' }}>+{it.n}</b><span className="k-q">Into the bank.</span></Viewable>;
  }
  if (it.kind === 'loan' && it.id) return <PackLoan id={it.id} />;
  return null;
}

/** A set's cards: the ones you have as painted faces beside their words, the rest as painted backs reading "Not found yet". */
export function AlbumSetCards({ set, have }: { set: AlbumSet; have: Set<string> }) {
  return (
    <ol className="ka-cards">
      {set.cards.map((card) => (
        <li key={card.id} className={have.has(card.id) ? undefined : 'miss'} style={{ ['--r' as string]: RARITY_HUE[card.rarity] } as CSSProperties}>
          {have.has(card.id) ? (
            <Viewable view={() => albumView(card, set.title)} className="cp-alb-row">
              <AlbumCardFace card={card} size={72} />
              <span className="cp-alb-words"><b>{card.title}</b><span className="k-q kb-small">{RARITY_NAME[card.rarity]}</span><span>{card.fact}</span></span>
            </Viewable>
          ) : cardBack(card.id) ? (
            <div className="cp-alb-row"><AlbumBack id={card.id} /><span className="cp-alb-words"><b>Not found yet</b><span className="kb-small">{RARITY_NAME[card.rarity]}</span></span></div>
          ) : <><b>Not found yet</b><span className="kb-small">{RARITY_NAME[card.rarity]}</span></>}
        </li>
      ))}
    </ol>
  );
}

/** Each set's emblem and colour (board two, "The album"). */
const SET_LOOK: [IconName, string][] = [['ground', '#ff9a76'], ['scope', '#8fdcb6'], ['tree', '#93c3dc'], ['pack', '#f2c46d'], ['desk', '#c2b2ff'], ['sheet', '#f4aedb'], ['map', '#ffd56a'], ['book', '#9fe0e8'], ['win', '#ffb27a'], ['people', '#b9e08a'], ['kit', '#ff7d9c'], ['route', '#d9e8f3']];

/** The album (board two): the count leads, then the sets as tiles with emblem, colour and progress. A tile opens its cards. */
export function AlbumPage() {
  const m = useModel();
  const [open, setOpen] = useState<string | null>(null);
  const [showing, setShowing] = useState(false);
  if (!m) return null;
  const switchDay = m.t.save.switch2a?.on;
  const finalPack = switchDay ? m.user.opened.findLast((pack) => pack.on === switchDay) : undefined;
  const sets = albumProgress(m.user);
  const have = collected(m.user);
  return (
    <div className="k-page">
      <div className="kb-lead">
        <Hero value={have.size} ink="#f2c46d" label={`of ${ALBUM_CARDS.length} cards`} />
        <span className="k-r"><span className="k-q">{sets.length} sets</span></span>
      </div>
      <Bar pct={(have.size / Math.max(1, ALBUM_CARDS.length)) * 100} c="#f2c46d" label={`${have.size} of ${ALBUM_CARDS.length} cards`} />
      <RunningLow pools={m.t.low} />
      <div className="kb-g2">
        {sets.flatMap(({ set, have: n, of, done }, i) => {
          const [icon, c] = SET_LOOK[i % SET_LOOK.length];
          const tile = (
            <button key={set.id} type="button" className={`k-panel k-tap ka-set${done ? ' dn' : ''}`} style={{ ['--ink' as string]: c } as CSSProperties} aria-expanded={open === set.id} onClick={() => setOpen(open === set.id ? null : set.id)}>
              <Icon name={done ? 'check' : icon} size={30} color={c} stroke={1.8} />
              <b className="nm">{set.title}</b>
              <Bar pct={(n / of) * 100} c={c} label={`${n} of ${of}`} />
              <span className="k-q">{n} of {of}</span>
            </button>
          );
          if (open !== set.id) return [tile];
          return [tile, (
            <section key={`${set.id}-cards`} className="k-panel ka-open" style={{ ['--ink' as string]: c } as CSSProperties} aria-label={`${set.title}: its cards`}>
              <PanelTop name={set.title} c={c} right={`${n} of ${of}`} />
              <span className="k-q">{set.blurb}</span>
              <span><b>{done ? 'Set reward' : 'Finish it for'}:</b> <span className="k-q">{set.reward.name}</span></span>
              <AlbumSetCards set={set} have={have} />
            </section>
          )];
        })}
      </div>
      <Note>Each set has its own colour and emblem. Finishing one gives its prize.</Note>
      <SetRewards m={m} />
      {finalPack && (
        showing ? <Walkout items={finalPack.items} onDone={() => setShowing(false)} />
          : <Action onClick={() => setShowing(true)}>See the final opening</Action>
      )}
      {m.user.opened.length > 0 && <><Sect>From your packs</Sect><PackHaul user={m.user} /></>}
    </div>
  );
}
const RARITY_HUE: Record<Rarity, string> = { bronze: '#e0955a', silver: '#d6e8f5', gold: '#ffcf4a', prism: '#ff7ad9', icon: '#ffa25c', legend: '#ffd56a' };
/** An album card full screen: glass in its rarity's colour, no words on the face; the fact and the set on the back. */
export function albumView(c: AlbumCard, setTitle: string): CardView {
  return {
    face: <AlbumCardFace card={c} fill />,
    back: <SimpleBack kicker={`${RARITY_NAME[c.rarity]} · ${setTitle}`} title={c.title} lines={[c.fact]} />,
    label: `${c.title}, ${RARITY_NAME[c.rarity]} album card`,
  };
}
function SetRewards({ m }: { m: Model }) {
  const done = albumProgress(m.user).filter((p) => p.done);
  if (!done.length) return null;
  return (
    <>
      <Sect>Set rewards, kept for good</Sect>
      <div className="kb-rows">{done.map((p) => <Panel key={p.set.id} ink="#f2c46d"><b style={{ color: '#f2c46d' }}>{p.set.reward.name}</b><span className="k-q">{p.set.reward.text}</span></Panel>)}</div>
    </>
  );
}
