/**
 * Shared markdown-it fence renderer for custom fence languages (diagram, table, mirror).
 * Parses the TITLE: directive and wraps the block in a .code-wrap div.
 */
import type MarkdownIt from 'markdown-it';
import type Token from 'markdown-it/lib/token.mjs';
import type { Options } from 'markdown-it';
import { parseTitleDirective } from '../util/fence.js';
import { parseFenceInfo } from '../util/fence-info.js';
import { escHtml } from '../util/escape.js';
import { getRenderContext } from './render-context.js';
import { renderDiagramCodeWrap } from '../renderer/blocks/diagram-block.js';
import { renderTableCodeWrap } from '../renderer/blocks/table-block.js';
import { renderMirrorCodeWrap } from '../renderer/blocks/mirror-block.js';

export interface FenceBlock {
  kind: string;
  aliases?: string[];
  renderDivClass: string;
}

const DEFAULT_FENCE_BLOCKS: FenceBlock[] = [
  { kind: 'diagram', aliases: ['dag', 'graph'], renderDivClass: 'diagram-render' },
  { kind: 'table', renderDivClass: 'table-render' },
  { kind: 'mirror', renderDivClass: 'mirror-render' },
];

/**
 * Registers custom fence handlers on markdown-it using a single dispatch rule.
 */
export function customFencesPlugin(md: MarkdownIt, blocks: FenceBlock[] = DEFAULT_FENCE_BLOCKS): void {
  const defaultFence = md.renderer.rules.fence?.bind(md.renderer) ||
    ((tokens: Token[], idx: number, options: Options, _env: unknown, self: MarkdownIt['renderer']) =>
      self.renderToken(tokens, idx, options));

  md.renderer.rules.fence = (
    tokens: Token[],
    idx: number,
    options: Options,
    env: unknown,
    self: MarkdownIt['renderer']
  ): string => {
    const token = tokens[idx];
    const parsedInfo = parseFenceInfo(token.info);
    const ctx = getRenderContext(env);

    const matchedBlock = blocks.find((b) => b.kind === parsedInfo.rawKind || (b.aliases && b.aliases.includes(parsedInfo.rawKind)));
    if (!matchedBlock) {
      const rendered = defaultFence(tokens, idx, options, env, self);
      if (ctx.mode === 'document') {
        return `<div class="code-wrap"><button class="copy-btn" type="button">Copy</button>${rendered}</div>`;
      }
      return rendered;
    }

    const dirStr = parsedInfo.direction;
    const dirAttr = dirStr ? ` data-direction="${dirStr}"` : '';
    const validSubkind = matchedBlock.kind === 'mirror' ? parsedInfo.subkind : '';
    const subkindAttr = validSubkind ? ` data-subkind="${escHtml(validSubkind)}"` : '';

    const { title, body } = parseTitleDirective(token.content);
    const safeTitle = escHtml(title);
    const safeContent = escHtml(body);
    const rawFence = `\`\`\`${token.info.trim()}\n${token.content.endsWith('\n') ? token.content : token.content + '\n'}\`\`\``;
    const safeRaw = escHtml(rawFence).replace(/\r?\n/g, '&#10;');

    if (ctx.mode === 'document') {
      if (matchedBlock.kind === 'diagram' && !ctx.options?.noDiagrams) {
        const fallbackTitle = ctx.nearestHeadingByToken.get(token) || ctx.docTitle;
        const rendered = renderDiagramCodeWrap({
          rawCode: body,
          titleAttr: title,
          dirAttr: dirStr,
          safeRawAttr: safeRaw,
          fallbackTitle,
          warnings: ctx.warnings,
          includeChrome: true,
        });
        if (rendered) return rendered + '\n';
      } else if (matchedBlock.kind === 'table' && !ctx.options?.noTables) {
        const rendered = renderTableCodeWrap({
          rawCode: body,
          titleAttr: title,
          safeRawAttr: safeRaw,
          docTitle: ctx.docTitle,
          warnings: ctx.warnings,
          linkResolver: ctx.tableLinkResolver,
          includeChrome: true,
        });
        if (rendered) return rendered + '\n';
      } else if (matchedBlock.kind === 'mirror') {
        const preParsed = ctx.mirror.preParsed.get(token);
        if (preParsed) {
          const rendered = renderMirrorCodeWrap({
            rawCode: body,
            titleAttr: title,
            subkindAttr: validSubkind,
            safeRawAttr: safeRaw,
            docTitle: ctx.docTitle,
            warnings: ctx.warnings,
            stats: ctx.mirror.stats,
            renderInline: (text: string) => md.renderInline(text, ctx),
            preParsed,
          });
          if (rendered) return rendered + '\n';
        }
      }

      // Fallback for skipped/empty custom fences in document mode
      const fallbackCopy = matchedBlock.kind === 'mirror' ? '' : '<button class="copy-btn" type="button">Copy</button>';
      return (
        `<div class="code-wrap ${matchedBlock.kind}" data-title="${safeTitle}"${dirAttr}${subkindAttr} data-raw="${safeRaw}">` +
        fallbackCopy +
        `<pre><code class="language-${matchedBlock.kind}">${safeContent}</code></pre>` +
        `<div class="${matchedBlock.renderDivClass}"></div>` +
        `</div>\n`
      );
    }

    return (
      `<div class="code-wrap ${matchedBlock.kind}" data-title="${safeTitle}"${dirAttr}${subkindAttr} data-raw="${safeRaw}">` +
      `<pre><code class="language-${matchedBlock.kind}">${safeContent}</code></pre>` +
      `<div class="${matchedBlock.renderDivClass}"></div>` +
      `</div>\n`
    );
  };
}
