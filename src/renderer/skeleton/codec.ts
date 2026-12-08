import { FRONTMATTER_BLOCK_RE } from '../../parser/frontmatter.js';
import { safeJsonForScript } from '../../util/escape.js';
import {
  PROSE,
  SKIP_RUN,
  spanAt,
  assembleFromSkeleton,
  type Segment,
  type Skeleton,
} from './assemble.js';

export { PROSE, SKIP_RUN, spanAt, assembleFromSkeleton, type Segment, type Skeleton };

/**
 * Detect the dominant line ending of a source string.
 * Counts CRLF pairs versus bare LF; a single trailing newline never counts.
 */
export function detectEol(src: string): '\n' | '\r\n' {
  const crlf = (src.match(/\r\n/g) ?? []).length;
  const lf = (src.match(/(?<!\r)\n/g) ?? []).length;
  return crlf > lf ? '\r\n' : '\n';
}

/**
 * Extract the verbatim frontmatter block, including its `---` fences.
 * Returns '' when the document does not open with a frontmatter block.
 */
export function extractFrontmatter(src: string): string {
  const m = src.match(FRONTMATTER_BLOCK_RE);
  return m ? m[0] : '';
}

/**
 * Drop every span whose DOM run already reproduces it, leaving only the slots a
 * browser genuinely cannot recover from the DOM.
 */
export function pruneSkeleton(sk: Skeleton, prose: string[]): Skeleton {
  if (!sk.spans) return sk;
  const keep: Record<number, string> = {};
  let slot = 0;
  for (const seg of sk.b) {
    if (seg !== PROSE) continue;
    const span = spanAt(sk.spans, slot);
    const run = prose[slot];
    if (span !== undefined && run !== undefined && span !== run) keep[slot] = span;
    slot++;
  }
  return { ...sk, spans: Object.keys(keep).length > 0 ? keep : undefined };
}

/**
 * Serialize the skeleton for the in-document download payload: `{name, skeleton}`.
 * `<` is escaped so source text can never break out of the `<script>` tag.
 */
export function serializeSkeletonPayload(sk: Skeleton, name: string): string {
  return safeJsonForScript({ name, skeleton: sk });
}

/** Parse and validate a skeleton JSON payload. */
export function parseSkeleton(text: string): Skeleton {
  const raw: unknown = JSON.parse(text);
  return validateSkeletonObject(raw);
}

/** Validate an already-parsed skeleton object. */
export function validateSkeletonObject(raw: unknown): Skeleton {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('invalid skeleton payload');
  }
  const sk = raw as Partial<Skeleton>;
  if (sk.v !== 1) throw new Error(`unsupported skeleton version: ${String(sk.v)}`);
  if (!Array.isArray(sk.b) || typeof sk.fm !== 'string') {
    throw new Error('malformed skeleton structure');
  }
  if (sk.eol !== '\n' && sk.eol !== '\r\n') {
    throw new Error('malformed skeleton line ending');
  }
  for (const seg of sk.b) {
    if (typeof seg !== 'string' && seg !== PROSE && seg !== SKIP_RUN) {
      throw new Error('malformed skeleton segment');
    }
  }
  if (sk.spans !== undefined && typeof sk.spans !== 'object') {
    throw new Error('malformed skeleton spans');
  }
  return sk as Skeleton;
}
