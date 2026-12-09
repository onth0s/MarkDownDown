/**
 * Custom markdown-it renderer rules for links, tables, heading mirror anchors, and prose text.
 */
import type MarkdownIt from 'markdown-it';
import { escHtml } from '../util/escape.js';
import { resolveFileLink } from '../util/file-link.js';
import { DOWNLOAD_BTNS_HTML } from '../renderer/blocks/chrome.js';
import { getRenderContext } from './render-context.js';

export function installRenderRules(md: MarkdownIt): void {
  // Resolve file:// links when md.render() is called standalone (in bare mode, resolveLinks didn't run)
  const defaultLinkOpen = md.renderer.rules.link_open || ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const ctx = getRenderContext(env);
    if (ctx.mode === 'bare') {
      const token = tokens[idx];
      const rawHref = token.attrGet('href');
      if (rawHref) {
        const resolved = resolveFileLink(rawHref, ctx.inputDir);
        if (resolved.href !== rawHref) {
          token.attrSet('href', resolved.href);
        }
        if (!resolved.exists && resolved.warning) {
          ctx.warnings.push(resolved.warning);
        }
      }
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  // Wrap GFM <table> elements directly in .code-wrap.table when in document mode
  const defaultTableOpen = md.renderer.rules.table_open || ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.table_open = (tokens, idx, options, env, self) => {
    const ctx = getRenderContext(env);
    const prefix = ctx.mode === 'document'
      ? `<div class="code-wrap table"><button class="copy-btn" type="button">Copy</button>${DOWNLOAD_BTNS_HTML}`
      : '';
    return prefix + defaultTableOpen(tokens, idx, options, env, self);
  };
  const defaultTableClose = md.renderer.rules.table_close || ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.table_close = (tokens, idx, options, env, self) => {
    const ctx = getRenderContext(env);
    const suffix = ctx.mode === 'document' ? '</div>' : '';
    return defaultTableClose(tokens, idx, options, env, self) + suffix;
  };

  // Inject mirror anchor dots on target headings when mirror.anchorMap is populated
  const defaultHeadingClose = md.renderer.rules.heading_close || ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.heading_close = (tokens, idx, options, env, self) => {
    const ctx = getRenderContext(env);
    let dotHtml = '';
    if (ctx.mirror.anchorMap.size > 0) {
      for (let j = idx - 1; j >= 0; j--) {
        if (tokens[j].type === 'heading_open') {
          const id = tokens[j].attrGet('id');
          if (id) {
            const anchor = ctx.mirror.anchorMap.get(id);
            if (anchor) {
              dotHtml = `<a href="#${escHtml(anchor.mirrorId)}" class="mirror-anchor-dot" data-mirror-target="${escHtml(anchor.mirrorId)}" title="View mirror probe: ${escHtml(anchor.title)}" aria-label="Mirror probe available"></a>`;
            }
          }
          break;
        }
      }
    }
    return dotHtml + defaultHeadingClose(tokens, idx, options, env, self);
  };

  // Splice word/word slashes in plain text with <wbr> break opportunities for mobile responsive wrapping,
  // and permit safe semantic <kbd>...</kbd> keyboard shortcuts without opening arbitrary HTML injection.
  const defaultTextRender = md.renderer.rules.text || ((tokens, idx) => md.utils.escapeHtml(tokens[idx].content));
  md.renderer.rules.text = (tokens, idx, options, env, self) => {
    const rendered = defaultTextRender(tokens, idx, options, env, self);
    return rendered
      .replace(/&lt;kbd&gt;([a-zA-Z0-9_+\- ]+?)&lt;\/kbd&gt;/gi, '<kbd>$1</kbd>')
      .replace(/([a-zA-Z0-9_\u00C0-\u024F])\/(?=[a-zA-Z0-9_\u00C0-\u024F])/g, '$1/<wbr>');
  };
}
