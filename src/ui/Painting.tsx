import { useState, type ReactNode } from 'react';
import { ART, type ArtEntry } from '../art/manifest';

function entryFor(id: string): ArtEntry | undefined {
  return Object.prototype.hasOwnProperty.call(ART, id) ? ART[id] : undefined;
}

function urlOf(e: ArtEntry): string {
  return import.meta.env.BASE_URL + e.src + '?v=' + e.v;
}

export function paintingUrl(id: string): string | null {
  const e = entryFor(id);
  return e ? urlOf(e) : null;
}

type Props = { id: string; alt?: string; className?: string; fallback?: ReactNode; eager?: boolean };

function PaintingImg({ entry, alt, className, fallback, eager }: Omit<Props, 'id'> & { entry: ArtEntry }): ReactNode {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return fallback ?? null;
  const cls = ['painting', className, loaded ? 'on' : ''].filter(Boolean).join(' ');
  return (
    <img
      ref={(img) => { if (img && img.complete && img.naturalWidth > 0) setLoaded(true); }}
      className={cls}
      src={urlOf(entry)}
      alt={alt}
      width={entry.w}
      height={entry.h}
      loading={eager ? undefined : 'lazy'}
      decoding="async"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
    />
  );
}

export function Painting({ id, alt = '', className, fallback, eager }: Props): ReactNode {
  const entry = entryFor(id);
  if (!entry) return fallback ?? null;
  return <PaintingImg key={id} entry={entry} alt={alt} className={className} fallback={fallback} eager={eager} />;
}
