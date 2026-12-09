/**
 * Pipeline stage: render markdown body to HTML.
 *
 * Renders via markdown-it in a single token-level pass (diagrams, tables,
 * mirror blocks, and .code-wrap chrome are rendered directly in rules).
 */
import path from 'node:path';
import type { PendingWikilink, CompileContext } from '../types.js';
import { extractInlineText } from '../util/inline-text.js';
import type Token from 'markdown-it/lib/token.mjs';
import { preParseMirrorBlocks, type MirrorStats } from '../renderer/blocks/mirror-block.js';
import { createRenderContext } from '../parser/render-context.js';

export interface RenderBodyResult {
  html: string;
  mirrorStats: MirrorStats;
}

export interface RenderBodyParams {
  ctx: CompileContext;
  pendingLinks: PendingWikilink[];
  assetBase64Map: Map<string, string>;
  tokens: Token[];
}

export function renderBody(params: RenderBodyParams): RenderBodyResult {
  const { ctx, pendingLinks, assetBase64Map, tokens } = params;
  const md = ctx.md;
  const options = ctx.options;
  const docTitle = ctx.title;
  const warnings = ctx.warnings;
  const docHeadings = ctx.headings;

  // Build link lookup map for fast render-time access
  const linkMap = new Map<string, PendingWikilink>();
  for (const pw of pendingLinks) {
    linkMap.set(`${pw.target}|${pw.display}`, pw);
  }

  const inputDir = path.dirname(options.inputFile);

  // Pre-compute nearest heading for each fence token in O(N)
  const nearestHeadingByToken = new WeakMap<Token, string>();
  let currentHeading = '';
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === 'heading_open') {
      const text = extractInlineText(tokens[i + 1]?.children).replace(/\s+/g, ' ').trim();
      if (text) currentHeading = text;
    } else if (tok.type === 'fence' && currentHeading) {
      nearestHeadingByToken.set(tok, currentHeading);
    }
  }

  const tableLinkResolver = (target: string, display: string): { href: string } | null => {
    const pw = linkMap.get(`${target}|${display}`) ?? linkMap.get(`${target}|${target}`);
    if (!pw || !pw.resolution) return null;
    const resolved = pw.resolution;
    switch (resolved.kind) {
      case 'heading':
        return { href: `#${resolved.heading.id}` };
      case 'image':
      case 'video':
      case 'doc': {
        if (options.outputMode === 'single' && assetBase64Map.has(resolved.asset.absolutePath)) {
          return { href: assetBase64Map.get(resolved.asset.absolutePath)! };
        }
        return { href: resolved.asset.relativePath };
      }
    }
  };

  const { anchorMap: mirrorAnchorMap, preParsed: mirrorPreParsed } = preParseMirrorBlocks(
    tokens,
    docHeadings,
    warnings,
  );
  const mirrorStats: MirrorStats = { blocks: 0, items: 0, probes: 0 };

  const renderCtx = createRenderContext({
    mode: 'document',
    warnings,
    inputDir,
    options,
    docTitle,
    linkMap,
    outputMode: options.outputMode,
    assetBase64Map,
    md,
    tableLinkResolver,
    mirror: {
      anchorMap: mirrorAnchorMap,
      preParsed: mirrorPreParsed,
      stats: mirrorStats,
    },
    nearestHeadingByToken,
  });

  const bodyHtml = md.renderer.render(tokens, md.options, renderCtx);
  return { html: bodyHtml, mirrorStats };
}
