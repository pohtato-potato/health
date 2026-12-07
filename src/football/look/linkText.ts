import { createElement, type ReactNode } from 'react';
import { NameLink } from '../../screens/football/b12/NameLink';

export type LinkKind = 'club' | 'person' | 'habit';
export interface LinkSubject { kind: LinkKind; id: string; name: string }

const OWN_ID = 'bra';

/**
 * Whether a habit player's page can be opened: not an academy place (`youth:` ids), and, when the page knows which
 * habit players exist (`known`), only one of those. A habit with no row has no page to show.
 */
export const habitLinkable = (id: string, known?: ReadonlySet<string>): boolean => !id.startsWith('youth:') && (known === undefined || known.has(id));

/** Where a name leads. Brabo's own id in any spelling opens the own club page. */
export function hrefFor({ kind, id, club }: { kind: LinkKind; id: string; club?: string }): string {
  if (kind === 'club') return `#/football/club-page?id=${encodeURIComponent(id === 'brabo' ? OWN_ID : id)}`;
  // `club` is the club page he was opened from: his page's Back returns to it.
  if (kind === 'person') return `#/football/world/person?id=${encodeURIComponent(id)}${club ? `&club=${encodeURIComponent(club === 'brabo' ? OWN_ID : club)}` : ''}`;
  return `#/football/player?id=${encodeURIComponent(id)}`;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface TextPiece { text: string; subject?: LinkSubject }

/**
 * Splits text into plain and linked pieces. Longest names first, whole words only, each subject's first match
 * only, and never inside another match. Accents, hyphens and apostrophes inside a name are fine.
 */
export function splitText(text: string, subjects: LinkSubject[]): TextPiece[] {
  const taken: { from: number; to: number; subject: LinkSubject }[] = [];
  const seen = new Set<string>();
  const ordered = [...subjects].filter((s) => s.name.trim() !== '').sort((a, b) => b.name.length - a.name.length);
  for (const subject of ordered) {
    const key = `${subject.kind}:${subject.id}`;
    if (seen.has(key)) continue;
    const word = '[\\p{L}\\p{N}_]';
    const re = new RegExp(`(?<!${word})${escape(subject.name)}(?!${word})`, 'gu');
    for (const m of text.matchAll(re)) {
      const from = m.index, to = from + m[0].length;
      if (taken.some((t) => from < t.to && to > t.from)) continue;
      taken.push({ from, to, subject });
      seen.add(key);
      break;
    }
  }
  taken.sort((a, b) => a.from - b.from);
  const out: TextPiece[] = [];
  let at = 0;
  for (const t of taken) {
    if (t.from > at) out.push({ text: text.slice(at, t.from) });
    out.push({ text: text.slice(t.from, t.to), subject: t.subject });
    at = t.to;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** The same, as React nodes: plain strings and NameLinks. */
export function linkText(text: string, subjects: LinkSubject[]): ReactNode[] {
  return splitText(text, subjects).map((p, i) => p.subject
    ? createElement(NameLink, { key: i, kind: p.subject.kind, id: p.subject.id, children: p.text })
    : p.text);
}
