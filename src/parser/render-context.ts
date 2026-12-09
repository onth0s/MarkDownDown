/**
 * Typed render context passed to markdown-it parse/render calls.
 * Replaces the untyped MarkdownRenderEnv property bag.
 */
import type MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import type { Options, PendingWikilink } from '../types.js';
import type { MirrorStats, PreParsedMirrorEntry } from '../renderer/blocks/mirror-block.js';

export interface RenderContext {
  readonly __isRenderContext: true;
  mode: 'document' | 'bare';
  docTitle: string;
  inputDir: string;
  outputMode: 'single' | 'split';
  warnings: string[];
  options?: Options;
  md?: MarkdownIt;
  wikilinkDepth: number;
  seenSlugs: Map<string, number>;
  linkMap: Map<string, PendingWikilink>;
  assetBase64Map: Map<string, string>;
  tableLinkResolver?: (target: string, display: string) => { href: string } | null;
  mirror: {
    anchorMap: Map<string, { mirrorId: string; title: string }>;
    preParsed: WeakMap<Token, PreParsedMirrorEntry>;
    stats: MirrorStats;
  };
  nearestHeadingByToken: WeakMap<Token, string>;
}

export type RenderContextInit = Partial<Omit<RenderContext, '__isRenderContext' | 'mirror'>> & {
  mirror?: Partial<RenderContext['mirror']>;
};

export function createRenderContext(init: RenderContextInit = {}): RenderContext {
  return {
    __isRenderContext: true,
    mode: init.mode ?? 'bare',
    docTitle: init.docTitle ?? '',
    inputDir: init.inputDir ?? process.cwd(),
    outputMode: init.outputMode ?? init.options?.outputMode ?? 'single',
    warnings: init.warnings ?? [],
    options: init.options,
    md: init.md,
    wikilinkDepth: init.wikilinkDepth ?? 0,
    seenSlugs: init.seenSlugs ?? new Map<string, number>(),
    linkMap: init.linkMap ?? new Map<string, PendingWikilink>(),
    assetBase64Map: init.assetBase64Map ?? new Map<string, string>(),
    tableLinkResolver: init.tableLinkResolver,
    mirror: {
      anchorMap: init.mirror?.anchorMap ?? new Map(),
      preParsed: init.mirror?.preParsed ?? new WeakMap(),
      stats: init.mirror?.stats ?? { blocks: 0, items: 0, probes: 0 },
    },
    nearestHeadingByToken: init.nearestHeadingByToken ?? new WeakMap<Token, string>(),
  };
}

const DEFAULT_BARE_CONTEXT = createRenderContext({ mode: 'bare' });

export function getRenderContext(env: unknown): RenderContext {
  if (env && typeof env === 'object' && '__isRenderContext' in env && (env as RenderContext).__isRenderContext) {
    return env as RenderContext;
  }
  return DEFAULT_BARE_CONTEXT;
}
