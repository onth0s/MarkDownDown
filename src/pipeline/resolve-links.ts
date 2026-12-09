/**
 * Pipeline stage: resolve wikilinks, rewrite file: links, and inline assets.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Heading, Asset, PendingWikilink, CompileContext } from '../types.js';
import { CompileError, toErrorMessage } from '../util/error.js';
import { resolveWikilink } from '../resolver/wikilink.js';
import { resolveFileLink } from '../util/file-link.js';
import { parseFenceInfo } from '../util/fence-info.js';
import { getMime } from '../util/mime.js';
import { recolorLogoSvgAsset } from '../renderer/logo.js';
import type Token from 'markdown-it/lib/token.mjs';

export interface ResolveResult {
  pendingLinks: PendingWikilink[];
  assetBase64Map: Map<string, string>;
}

/**
 * Extract wikilink strings from raw table/mirror block content, ignoring inline code spans
 * and backslash escapes while preserving adjacent links like [[a]][[b]].
 */
function extractWikilinksFromContent(content: string): Array<{ target: string; display: string }> {
  const links: Array<{ target: string; display: string }> = [];
  let i = 0;
  const n = content.length;

  while (i < n) {
    if (content[i] === '\\' && i + 1 < n) {
      i += 2;
      continue;
    }
    if (content[i] === '`') {
      let ticks = 1;
      while (i + ticks < n && content[i + ticks] === '`') ticks++;
      const closeIdx = content.indexOf('`'.repeat(ticks), i + ticks);
      if (closeIdx !== -1) {
        i = closeIdx + ticks;
        continue;
      }
      i += ticks;
      continue;
    }
    if (content[i] === '[' && content[i + 1] === '[') {
      const closeIdx = content.indexOf(']]', i + 2);
      if (closeIdx !== -1) {
        const inner = content.slice(i + 2, closeIdx);
        if (!inner.includes('\n') && !inner.includes('[[')) {
          const pipeIdx = inner.indexOf('|');
          const target = (pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner).trim();
          const display = (pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : inner).trim() || target;
          if (target) links.push({ target, display });
          i = closeIdx + 2;
          continue;
        }
      }
    }
    i++;
  }

  return links;
}

/** Resolve all inline and custom-fence wikilinks against document headings and assets. */
export function resolveWikilinks(
  tokens: Token[],
  headings: Heading[],
  assets: Asset[],
): PendingWikilink[] {
  const pendingLinks: PendingWikilink[] = [];
  const errors: string[] = [];

  const resolveOne = (target: string, display: string): void => {
    try {
      const resolved = resolveWikilink(target, display, headings, assets);
      pendingLinks.push({ target, display, resolution: resolved });
    } catch (err) {
      const msg = toErrorMessage(err);
      pendingLinks.push({ target, display, resolution: null, error: msg });
      errors.push(msg);
    }
  };

  for (const token of tokens) {
    if (token.type === 'inline' && token.children) {
      for (const child of token.children) {
        if (child.type === 'wikilink') {
          const target = child.content;
          resolveOne(target, child.info || target);
        }
      }
    } else if (token.type === 'fence') {
      const { canonicalKind } = parseFenceInfo(token.info);
      if (canonicalKind === 'table' || canonicalKind === 'mirror') {
        for (const { target, display } of extractWikilinksFromContent(token.content)) {
          resolveOne(target, display);
        }
      }
    }
  }

  if (errors.length > 0) {
    throw new CompileError(
      'Compilation failed: unresolved or ambiguous wikilinks.\n' + errors.join('\n'),
    );
  }

  return pendingLinks;
}

/** Rewrite relative `file:` links on `link_open` tokens and emit warnings for missing targets. */
export function rewriteFileLinks(
  tokens: Token[],
  inputDir: string,
  warnings: string[],
): void {
  for (const token of tokens) {
    if (token.type !== 'inline' || !token.children) continue;
    for (const child of token.children) {
      if (child.type !== 'link_open') continue;
      const rawHref = child.attrGet('href');
      if (!rawHref) continue;
      const resolved = resolveFileLink(rawHref, inputDir);
      if (resolved.href !== rawHref) {
        child.attrSet('href', resolved.href);
      }
      if (!resolved.exists && resolved.warning) {
        warnings.push(resolved.warning);
      }
    }
  }
}

/** Build base64 data URI map for referenced image/video assets in `--single` mode. */
export function inlineAssets(
  tokens: Token[],
  pendingLinks: PendingWikilink[],
  assets: Asset[],
  outputMode: 'single' | 'split',
  accent: string | undefined,
  warnings: string[],
): Map<string, string> {
  const assetBase64Map = new Map<string, string>();
  if (outputMode !== 'single') return assetBase64Map;

  const referencedPaths = new Set<string>();
  for (const pw of pendingLinks) {
    if (pw.resolution && (pw.resolution.kind === 'image' || pw.resolution.kind === 'video')) {
      referencedPaths.add(pw.resolution.asset.absolutePath);
    }
  }
  for (const token of tokens) {
    if (token.type !== 'inline' || !token.children) continue;
    for (const child of token.children) {
      if (child.type !== 'image') continue;
      const src = child.attrGet('src');
      if (!src) continue;
      const matching = assets.find(
        a => a.relativePath === src || path.basename(a.relativePath) === path.basename(src) || a.absolutePath === src,
      );
      if (matching) referencedPaths.add(matching.absolutePath);
    }
  }

  const targetAssets = (tokens.length === 0 && pendingLinks.length === 0)
    ? assets
    : assets.filter(a => referencedPaths.has(a.absolutePath));

  for (const asset of targetAssets) {
    if (asset.kind !== 'image' && asset.kind !== 'video') continue;
    try {
      let data: Buffer = fs.readFileSync(asset.absolutePath);
      const ext = path.extname(asset.absolutePath).slice(1).toLowerCase();
      if (ext === 'svg' && (asset.relativePath.includes('mdpp-logo') || asset.absolutePath.includes('mdpp-logo')) && accent) {
        data = recolorLogoSvgAsset(data, accent);
      }
      const mime = getMime(ext);
      assetBase64Map.set(asset.absolutePath, `data:${mime};base64,${data.toString('base64')}`);
    } catch {
      warnings.push(`Could not read asset: ${asset.relativePath}`);
    }
  }

  return assetBase64Map;
}

/** Composite pipeline stage: wikilink resolution + file-link rewriting + single-file asset inlining. */
export function resolveLinks(
  tokens: Token[],
  assets: Asset[],
  ctx: CompileContext,
): ResolveResult {
  const pendingLinks = resolveWikilinks(tokens, ctx.headings, assets);
  rewriteFileLinks(tokens, path.dirname(ctx.options.inputFile), ctx.warnings);
  const assetBase64Map = inlineAssets(
    tokens,
    pendingLinks,
    assets,
    ctx.options.outputMode,
    ctx.options.accent,
    ctx.warnings,
  );
  return { pendingLinks, assetBase64Map };
}
