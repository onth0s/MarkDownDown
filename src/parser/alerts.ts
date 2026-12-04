import type MarkdownIt from 'markdown-it';
import { uniqueSlug } from './headings.js';
import { escHtml } from '../util/escape.js';

// Support callout alerts with optional string identifier: [!] or [!STRING]
const ALERT_RE = /^\[!(?:([a-zA-Z0-9_\u00C0-\u024F\s-]+))?\](?:\r?\n|\s+|$)/i;

/**
 * Alerts plugin: converts GitHub-style blockquote alerts ([!NOTE], [!WARNING], etc.)
 * into styled .alert divs with .alert-title bars.
 */
export function alertsPlugin(md: MarkdownIt): void {
  md.core.ruler.after('block', 'github_alerts', (state) => {
    const tokens = state.tokens;
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type !== 'blockquote_open') continue;

      let firstInlineIdx = -1;
      let searchDepth = 1;
      for (let j = i + 1; j < tokens.length; j++) {
        if (tokens[j].type === 'blockquote_open') {
          searchDepth++;
        } else if (tokens[j].type === 'blockquote_close') {
          searchDepth--;
          if (searchDepth === 0) break;
        } else if (searchDepth === 1 && tokens[j].type === 'inline') {
          firstInlineIdx = j;
          break;
        }
      }

      if (firstInlineIdx === -1) continue;
      const inlineTok = tokens[firstInlineIdx];
      const match = inlineTok.content.match(ALERT_RE);
      if (!match) continue;

      const rawType = (match[1] || '').trim();
      const title = rawType ? (rawType.charAt(0).toUpperCase() + rawType.slice(1)) : '';

      inlineTok.content = inlineTok.content.slice(match[0].length).trim();

      // If the inline token is now empty and wrapped in paragraph_open/close, remove the paragraph wrapper
      if (!inlineTok.content && tokens[firstInlineIdx - 1]?.type === 'paragraph_open' && tokens[firstInlineIdx + 1]?.type === 'paragraph_close') {
        tokens.splice(firstInlineIdx - 1, 3);
      }

      const bqOpen = tokens[i];
      bqOpen.tag = 'div';
      bqOpen.attrSet('class', 'alert');
      if (title) {
        bqOpen.meta = Object.assign(bqOpen.meta || {}, { alertTitle: title });
        bqOpen.attrSet('id', uniqueSlug(state, title));
      }

      if (title) {
        const titleTok = new state.Token('html_inline', '', 0);
        titleTok.content = `<div class="alert-title"><span class="alert-label">${escHtml(title)}</span></div>\n`;
        tokens.splice(i + 1, 0, titleTok);
      }

      let depth = 1;
      for (let k = i + (title ? 2 : 1); k < tokens.length; k++) {
        if (tokens[k].type === 'blockquote_open') depth++;
        else if (tokens[k].type === 'blockquote_close') {
          depth--;
          if (depth === 0) {
            tokens[k].tag = 'div';
            break;
          }
        }
      }
    }
  });
}
