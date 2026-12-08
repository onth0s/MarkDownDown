import { SKELETON } from '../../constants.js';

/** Placeholder opcode: take the next prose run from the DOM, in document order. */
export const PROSE = SKELETON.PROSE;

/**
 * Opcode: consume the next DOM prose run WITHOUT emitting it. Used when a
 * PROSE slot was replaced by a source-verbatim literal (byte fidelity), so
 * run/slot alignment is preserved.
 */
export const SKIP_RUN = SKELETON.SKIP_RUN;

/** A skeleton segment: literal source text, a PROSE slot, or a SKIP_RUN. */
export type Segment = string | typeof PROSE | typeof SKIP_RUN;

export interface Skeleton {
  v: 1;
  /** Verbatim frontmatter text ('' when the document has none). */
  fm: string;
  /** Ordered block templates. */
  b: Segment[];
  /** Dominant line ending of the source. */
  eol: '\n' | '\r\n';
  /** Verbatim source text per PROSE slot. */
  spans?: string[] | Record<number, string>;
}

/** Read a slot's source span from either `spans` shape; undefined when absent. */
export function spanAt(spans: Skeleton['spans'], slot: number): string | undefined {
  if (!spans) return undefined;
  if (Array.isArray(spans)) {
    const v = spans[slot];
    return typeof v === 'string' ? v : undefined;
  }
  if (Object.hasOwn(spans, slot)) {
    const v = spans[slot];
    return typeof v === 'string' ? v : undefined;
  }
  return undefined;
}

/**
 * Rebuild markdown source from a skeleton plus the prose runs read from the DOM.
 * Applies `sk.spans` overrides for slots whose DOM run differs from the source.
 */
export function assembleFromSkeleton(sk: Skeleton, prose: string[]): string {
  const b = sk.b;
  const parts: string[] = [sk.fm || ''];
  let p = 0;
  let slot = 0;
  for (let i = 0; i < b.length; i++) {
    const seg = b[i];
    if (seg === PROSE) {
      const run = p < prose.length ? prose[p] : undefined;
      p++;
      const span = spanAt(sk.spans, slot);
      slot++;
      parts.push(span !== undefined ? span : (run ?? ''));
    } else if (seg === SKIP_RUN) {
      p++;
      slot++;
    } else if (typeof seg === 'number') {
      parts.push(p < prose.length ? prose[p] : '');
      p++;
    } else {
      parts.push(seg);
    }
  }
  const joined = parts.join('');
  return sk.eol === '\r\n' ? joined.replace(/(?<!\r)\n/g, '\r\n') : joined;
}
