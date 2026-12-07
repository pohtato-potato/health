import type { ReactNode } from 'react';
import { hrefFor, type LinkKind } from '../../../football/look/linkText';

/** A name that opens its page: a plain anchor in the text's own colour, underlined. Never put it inside a link or button. */
export function NameLink({ kind, id, children, className }: { kind: LinkKind; id: string; children: ReactNode; className?: string }) {
  return <a className={className ? `b12-link ${className}` : 'b12-link'} href={hrefFor({ kind, id })}
    style={{ color: 'inherit', textDecoration: 'underline' }}>{children}</a>;
}
