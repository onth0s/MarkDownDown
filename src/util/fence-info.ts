/**
 * Shared parser for fenced code block info strings (e.g., `diagram LR`, `mirror qa`).
 */

export type CanonicalFenceKind = 'diagram' | 'table' | 'mirror';

export interface ParsedFenceInfo {
  /** Lowercased first word of the info string. */
  rawKind: string;
  /** Canonical custom fence kind if matched, or null for ordinary code blocks. */
  canonicalKind: CanonicalFenceKind | null;
  /** Optional second word (trimmed, original case). */
  arg: string;
  /** Validated uppercase direction for diagram blocks (TB, TD, BT, LR, RL), or ''. */
  direction: string;
  /** Validated lowercase subkind for mirror blocks, or ''. */
  subkind: string;
}

const FENCE_ALIASES: Record<string, CanonicalFenceKind> = {
  diagram: 'diagram',
  dag: 'diagram',
  graph: 'diagram',
  table: 'table',
  mirror: 'mirror',
};

const DIRECTION_RE = /^(TB|TD|BT|LR|RL)$/i;
const SUBKIND_RE = /^[a-z0-9_-]+$/;

/** Parse a markdown-it fence token's `info` string into canonical kind, direction, and subkind. */
export function parseFenceInfo(info: string): ParsedFenceInfo {
  const words = info.trim().split(/\s+/);
  const rawKind = words[0]?.toLowerCase() ?? '';
  const canonicalKind = FENCE_ALIASES[rawKind] ?? null;
  const arg = words[1] ?? '';

  const upperArg = arg.toUpperCase();
  const direction = DIRECTION_RE.test(upperArg) ? upperArg : '';

  const lowerArg = arg.toLowerCase();
  const subkind = canonicalKind === 'mirror' && SUBKIND_RE.test(lowerArg) ? lowerArg : '';

  return { rawKind, canonicalKind, arg, direction, subkind };
}
