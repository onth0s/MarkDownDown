/**
 * Render a single ```table fence block to a .code-wrap.table container with inline SVG.
 */
import { tableParse, tableBuildSvg, type LinkResolver } from '../table-svg.js';
import { escHtml } from '../../util/escape.js';
import { toErrorMessage } from '../../util/error.js';
import { buildGraphicChrome } from './chrome.js';

export function renderTableCodeWrap(params: {
  rawCode: string;
  titleAttr: string;
  safeRawAttr: string;
  docTitle: string;
  warnings: string[];
  linkResolver?: LinkResolver;
  includeChrome?: boolean;
}): string | null {
  const { rawCode, titleAttr, safeRawAttr, docTitle, warnings, linkResolver, includeChrome = false } = params;
  try {
    const tblTitle = titleAttr || docTitle;
    const model = tableParse(rawCode);
    if (!model.headers.length) {
      warnings.push('table: no headers found, skipped render');
      return null;
    }
    const svg = tableBuildSvg(model, tblTitle, linkResolver);
    const safeContent = escHtml(rawCode);
    const safeTitle = escHtml(tblTitle);
    const labelsJson = escHtml(JSON.stringify(model.labels));
    const rawOutAttr = safeRawAttr ? ` data-raw="${safeRawAttr}"` : '';
    const chrome = includeChrome ? buildGraphicChrome(safeTitle, true) : '';
    return (
      `<div class="code-wrap table" data-title="${safeTitle}"${rawOutAttr} data-labels="${labelsJson}">` +
      chrome +
      `<pre><code class="language-table">${safeContent}</code></pre>` +
      `<div class="table-render">${svg}</div>` +
      `</div>`
    );
  } catch (err) {
    warnings.push(`table render failed: ${toErrorMessage(err)}`);
    return null;
  }
}
