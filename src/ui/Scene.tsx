import { useState, type CSSProperties, type ReactNode } from 'react';
import { paintingUrl } from './Painting';

type Common = {
  /** A painting id from the art manifest. */
  painting: string;
  /** object-position of the picture, e.g. '40% 40%'. */
  focal?: string;
  /** Describes the picture; leave out (or set `decorative`) when the picture carries no information. */
  alt?: string;
  decorative?: boolean;
  /** A CSS filter, e.g. 'saturate(.6) brightness(.9)'; Today raises saturation as rings close. */
  grade?: string;
  className?: string;
  children?: ReactNode;
};

/** The shared image: a missing entry or a failed load leaves nothing (no broken icon), so the ground shows. */
function Pic({ painting, focal, alt, decorative, cls }: Pick<Common, 'painting' | 'focal' | 'alt' | 'decorative'> & { cls: string }) {
  const url = paintingUrl(painting);
  const [bad, setBad] = useState<string>();
  const failed = bad === painting;
  if (!url || failed) return null;
  return (
    <img
      className={cls}
      src={url}
      alt={decorative || !alt ? '' : alt}
      aria-hidden={decorative || !alt ? true : undefined}
      decoding="async"
      style={focal ? { objectPosition: focal } : undefined}
      onError={() => setBad(painting)}
    />
  );
}

/** The page's lead painting: edge to edge, behind the status bar, fading into the page at its foot. */
export function Scene({ painting, focal, height, grade, alt, decorative, scrim, className, children }: Common & { height?: number | string; scrim?: boolean }) {
  const style = { ...(height !== undefined ? { '--scene-h': typeof height === 'number' ? `${height}px` : height } : null), ...(grade ? { '--scene-grade': grade } : null) } as CSSProperties;
  return (
    <div className={['scene', scrim ? 'scrim' : '', className].filter(Boolean).join(' ')} style={style}>
      <Pic painting={painting} focal={focal} alt={alt} decorative={decorative} cls="scene-img" />
      {children ? <div className="scene-body">{children}</div> : null}
    </div>
  );
}

/** A framed picture for a section with a picture of its own. The dark fade sits only behind the caption. */
export function Frame({ painting, focal, height, grade, alt, decorative, caption, crest, className, children }: Common & { height?: number | string; caption?: ReactNode; crest?: ReactNode }) {
  const url = paintingUrl(painting);
  const [bad, setBad] = useState<string>();
  const failed = bad === painting;
  const style = { ...(height !== undefined ? { '--frame-h': typeof height === 'number' ? `${height}px` : height } : null), ...(grade ? { '--frame-grade': grade } : null) } as CSSProperties;
  return (
    <figure className={['frame', !url || failed ? 'empty' : '', className].filter(Boolean).join(' ')} style={style}>
      {url && !failed ? (
        <img
          className="frame-img"
          src={url}
          alt={decorative || !alt ? '' : alt}
          aria-hidden={decorative || !alt ? true : undefined}
          loading="lazy"
          decoding="async"
          style={focal ? { objectPosition: focal } : undefined}
          onError={() => setBad(painting)}
        />
      ) : null}
      {crest ? <div className="frame-crest">{crest}</div> : null}
      {caption || children ? <figcaption>{caption}{children}</figcaption> : null}
    </figure>
  );
}
