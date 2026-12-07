import type { MouseEvent, ReactNode } from 'react';
import { hrefFor, type LinkKind } from '../../../football/look/linkText';
import { go } from '../../../router';

/** The route an in-app address (`#/path?a=b`) stands for; nothing for any other address. */
export function routeOf(href: string): { path: string; params: Record<string, string> } | undefined {
  if (!href.startsWith('#/')) return undefined;
  const [path, query = ''] = href.slice(1).split('?');
  return { path, params: Object.fromEntries(new URLSearchParams(query)) };
}

/**
 * A plain left click on an in-app anchor goes through the router, which also scrolls to the top: an anchor alone changes
 * the hash and leaves the next page half-way down. Modified and middle clicks are the browser's (a new tab).
 */
export function openOnClick(e: MouseEvent<HTMLAnchorElement>): void {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
  const a = e.currentTarget;
  if (a.target && a.target !== '_self') return;
  const to = routeOf(a.getAttribute('href') ?? '');
  if (!to) return;
  e.preventDefault();
  go(to.path, to.params);
}

/**
 * A name that opens its page: a plain anchor in the text's own colour, underlined. Never put it inside a link or button.
 * `label` is the full name when the text is a short form of it.
 */
export function NameLink({ kind, id, children, className, label, club }: { kind: LinkKind; id: string; children: ReactNode; className?: string; label?: string; club?: string }) {
  return <a className={className ? `b12-link ${className}` : 'b12-link'} href={hrefFor({ kind, id, club })} onClick={openOnClick}
    {...(label ? { 'aria-label': label, title: label } : {})} style={{ color: 'inherit', textDecoration: 'underline' }}>{children}</a>;
}
