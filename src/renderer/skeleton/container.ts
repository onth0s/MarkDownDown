import type Token from 'markdown-it/lib/token.mjs';
import type { Segment } from './codec.js';
import { findInBase } from './locate.js';
import { inlineSegments } from './inline.js';

export interface ContainerScan {
  /** Index of the matching close token. */
  end: number;
  /** Last source line touched inside the container. */
  maxMapEnd: number;
  /** Indexes of the inline tokens inside the container, in order. */
  inlines: number[];
}

/** Find a container's scope from its opening token. */
export function scanContainer(tokens: Token[], open: number): ContainerScan {
  const openType = tokens[open].type;
  const closeType = openType.replace(/_open$/, '_close');
  const inlines: number[] = [];
  let depth = 1;
  let maxMapEnd = tokens[open].map ? tokens[open].map[1] : 0;
  let j = open + 1;
  while (j < tokens.length) {
    const t = tokens[j];
    if (t.type === openType) {
      depth++;
    } else if (t.type === closeType) {
      depth--;
      if (depth === 0) break;
    }
    if (t.map) maxMapEnd = Math.max(maxMapEnd, t.map[1]);
    if (t.type === 'inline') inlines.push(j);
    j++;
  }
  return { end: j, maxMapEnd, inlines };
}

/**
 * Walk `base` across every line of `content` starting at `found`, returning
 * the continuation-line prefixes stripped by markdown-it (e.g. `> `, `  `)
 * and the exact end offset of `content` inside `base`.
 */
function measureInBase(base: string, content: string, found: number): { prefixes: string[]; end: number } {
  const contentLines = content.split('\n');
  const prefixes: string[] = [];
  let pos = found + contentLines[0].length;
  for (let k = 1; k < contentLines.length; k++) {
    if (base[pos] === '\n') pos++;
    const line = contentLines[k];
    if (line === '') {
      const nl = base.indexOf('\n', pos);
      const lineEnd = nl < 0 ? base.length : nl;
      prefixes.push(base.slice(pos, lineEnd));
      pos = lineEnd;
    } else {
      const at = base.indexOf(line, pos);
      if (at >= 0) {
        prefixes.push(base.slice(pos, at));
        pos = at + line.length;
      } else {
        prefixes.push('');
        pos = Math.min(pos + line.length, base.length);
      }
    }
  }
  return { prefixes, end: pos };
}

/**
 * Walk a container (list / blockquote / table) against a verbatim slice of its
 * source lines.
 */
export function containerSegments(base: string, inlines: Token[]): { segs: Segment[]; spans: string[] } {
  const segs: Segment[] = [];
  const spans: string[] = [];
  let cursor = 0;
  for (const tok of inlines) {
    const content = tok.content ?? '';
    if (content === '') continue;
    const found = findInBase(base, content, cursor);
    segs.push(base.slice(cursor, found));
    const { prefixes, end } = measureInBase(base, content, found);
    const r = inlineSegments(content, tok.children ?? []);

    if (prefixes.some((p) => p !== '')) {
      let nlIdx = 0;
      let spanIdx = 0;
      const restorePrefixes = (s: string): string =>
        s.replace(/\n/g, () => '\n' + (prefixes[nlIdx++] ?? ''));
      for (const seg of r.segs) {
        if (typeof seg === 'string') {
          segs.push(restorePrefixes(seg));
        } else {
          segs.push(seg);
          spans.push(restorePrefixes(r.spans[spanIdx++] ?? ''));
        }
      }
    } else {
      segs.push(...r.segs);
      spans.push(...r.spans);
    }

    const tailNl = base.indexOf('\n', end);
    const tailSlice = tailNl < 0 ? base.slice(end) : base.slice(end, tailNl);
    const ws = /^[ \t]*$/.test(tailSlice) ? tailSlice : '';
    if (ws) segs.push(ws);
    cursor = end + ws.length;
  }
  segs.push(base.slice(cursor));
  return { segs, spans };
}
