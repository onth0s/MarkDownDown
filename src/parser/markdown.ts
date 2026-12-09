/**
 * Markdown++ parser: assembles markdown-it with all plugins and custom renderer rules.
 * Returns a configured MarkdownIt instance ready to tokenize .mdd source.
 */
import MarkdownIt from 'markdown-it';
import { headingsPlugin } from './headings.js';
import { alertsPlugin } from './alerts.js';
import { wikilinkPlugin } from './wikilink.js';
import { customFencesPlugin } from './fence-wrapper.js';
import { mathPlugin } from './math.js';
import { installRenderRules } from './render-rules.js';
import { isSafeUrl } from '../util/escape.js';

export function createMarkdownParser(): MarkdownIt {
  const md = new MarkdownIt({
    html: false,
    linkify: false,
    typographer: true,
  });

  // Allow file:, vscode:, http:, https:, mailto:, relative URLs while blocking unsafe scripting
  md.validateLink = (url: string) => isSafeUrl(url);

  headingsPlugin(md);
  alertsPlugin(md);
  customFencesPlugin(md);
  wikilinkPlugin(md);
  mathPlugin(md);
  installRenderRules(md);

  return md;
}
