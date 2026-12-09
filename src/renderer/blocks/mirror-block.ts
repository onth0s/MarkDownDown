/**
 * Pre-parse and render ```mirror fence blocks into interactive Mirror Mode cards.
 */
import type Token from 'markdown-it/lib/token.mjs';
import { mirrorParse, mirrorBuildHtml, allocateMirrorId } from '../mirror/index.js';
import { resolveHeading } from '../../resolver/heading.js';
import { escHtml } from '../../util/escape.js';
import { parseTitleDirective } from '../../util/fence.js';
import { parseFenceInfo } from '../../util/fence-info.js';
import { toErrorMessage } from '../../util/error.js';
import type { Heading, MirrorBlockModel } from '../../types.js';

export interface MirrorStats {
  blocks: number;
  items: number;
  probes: number;
}

export interface PreParsedMirrorEntry {
  model: MirrorBlockModel;
  titleAttr: string;
  subkindAttr: string;
}

function normalizeTarget(raw: string): string {
  let t = raw.trim();
  if (t.startsWith('[[') && t.endsWith(']]')) {
    t = t.slice(2, -2).trim();
  } else if (t.startsWith('#')) {
    t = t.slice(1).trim();
  } else if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

/** Resolve a mirror block's TARGET directive against document headings. */
export function resolveMirrorTarget(
  model: MirrorBlockModel,
  docHeadings: Heading[],
  warnings: string[],
  anchorMap: Map<string, { mirrorId: string; title: string }>,
): void {
  if (!model.target) return;
  const norm = normalizeTarget(model.target);
  const matchResult = resolveHeading(norm, docHeadings);
  if (matchResult.type === 'match') {
    model.targetId = matchResult.heading.id;
    anchorMap.set(model.targetId, { mirrorId: model.id, title: model.title || 'Semantic Probe' });
  } else if (matchResult.type === 'ambiguous') {
    warnings.push(
      `mirror block (${model.id}): TARGET "${model.target}" is ambiguous (matches: ${matchResult.candidates.map((c) => c.heading.text).join(', ')})`,
    );
  } else {
    const byId = docHeadings.find((h) => h.id === norm || h.id.toLowerCase() === norm.toLowerCase());
    if (byId) {
      model.targetId = byId.id;
      anchorMap.set(model.targetId, { mirrorId: model.id, title: model.title || 'Semantic Probe' });
    } else {
      warnings.push(`mirror block (${model.id}): TARGET "${model.target}" could not be resolved to any heading`);
    }
  }
}

/** Render a single mirror block directly from pre-parsed fence data. */
export function renderMirrorCodeWrap(params: {
  rawCode: string;
  titleAttr: string;
  subkindAttr: string;
  safeRawAttr: string;
  docTitle: string;
  warnings: string[];
  stats: MirrorStats;
  renderInline?: (text: string) => string;
  preParsed: PreParsedMirrorEntry;
}): string | null {
  const { rawCode, titleAttr, subkindAttr, safeRawAttr, docTitle, warnings, stats, renderInline, preParsed } = params;
  try {
    const model = preParsed.model;

    stats.blocks++;
    stats.items += model.items.length;
    stats.probes += model.probes.length;

    const rendered = mirrorBuildHtml(model, titleAttr || docTitle, renderInline);
    const safeContent = escHtml(rawCode);
    const rawOutAttr = safeRawAttr ? ` data-raw="${safeRawAttr}"` : '';
    const subkindOutAttr = subkindAttr ? ` data-subkind="${escHtml(subkindAttr)}"` : '';

    return (
      `<div class="code-wrap mirror" data-title="${escHtml(titleAttr || model.title || '')}"${subkindOutAttr}${rawOutAttr}>` +
      `<pre><code class="language-mirror">${safeContent}</code></pre>` +
      `<div class="mirror-render">${rendered}</div>` +
      `</div>`
    );
  } catch (err) {
    warnings.push(`mirror render failed: ${toErrorMessage(err)}`);
    return null;
  }
}

/** Pre-parse all mirror fence tokens once with error handling, anchor resolution, and empty-block filtering. */
export function preParseMirrorBlocks(
  tokens: Token[],
  docHeadings: Heading[],
  warnings: string[],
): {
  anchorMap: Map<string, { mirrorId: string; title: string }>;
  preParsed: WeakMap<Token, PreParsedMirrorEntry>;
} {
  const seenIds = new Map<string, number>();
  const anchorMap = new Map<string, { mirrorId: string; title: string }>();
  const preParsed = new WeakMap<Token, PreParsedMirrorEntry>();

  for (const tok of tokens) {
    if (tok.type !== 'fence') continue;
    const { canonicalKind, subkind } = parseFenceInfo(tok.info);
    if (canonicalKind !== 'mirror') continue;
    const { title, body } = parseTitleDirective(tok.content);
    const blockId = allocateMirrorId(body, seenIds);
    try {
      const model = mirrorParse(body, subkind, blockId);
      if (title && !model.title) model.title = title;
      if (model.items.length === 0 && model.probes.length === 0) {
        warnings.push(`mirror block (${model.id}): no questions or probes found, skipped render`);
        continue;
      }
      resolveMirrorTarget(model, docHeadings, warnings, anchorMap);
      preParsed.set(tok, { model, titleAttr: title, subkindAttr: subkind });
    } catch (err) {
      warnings.push(`mirror render failed: ${toErrorMessage(err)}`);
    }
  }
  return { anchorMap, preParsed };
}
