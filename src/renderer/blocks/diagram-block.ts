/**
 * Render a single ```diagram fence block to a .code-wrap.diagram container with inline SVG.
 */
import { diagramParse, diagramLayout, diagramBuildSvg, resolveGeometry } from '../diagram/index.js';
import { escHtml } from '../../util/escape.js';
import { toErrorMessage } from '../../util/error.js';
import { buildGraphicChrome } from './chrome.js';

export function renderDiagramCodeWrap(params: {
  rawCode: string;
  titleAttr: string;
  dirAttr: string;
  safeRawAttr: string;
  fallbackTitle: string;
  warnings: string[];
  includeChrome?: boolean;
}): string | null {
  const { rawCode, titleAttr, dirAttr, safeRawAttr, fallbackTitle, warnings, includeChrome = false } = params;
  const diagTitle = titleAttr || fallbackTitle;
  try {
    const model = diagramParse(rawCode, dirAttr);
    if (model.nodes.size === 0) {
      warnings.push('diagram: no nodes found, skipped render');
      return null;
    }
    diagramLayout(model);
    if (model.warnings) warnings.push(...model.warnings);

    const orientations: Array<'TB' | 'LR'> = model.direction === 'auto'
      ? ['TB', 'LR']
      : [model.horizontal ? 'LR' : 'TB'];
    for (const o of orientations) {
      for (const w of resolveGeometry(model, o).warnings) {
        warnings.push(`diagram "${diagTitle}": ${w}`);
      }
    }

    let svg: string;
    if (model.direction === 'auto') {
      const svgTB = diagramBuildSvg(model, diagTitle, false);
      const svgLR = diagramBuildSvg(model, diagTitle, true);
      svg = `<div class="diagram-tb">${svgTB}</div><div class="diagram-lr">${svgLR}</div>`;
    } else {
      svg = diagramBuildSvg(model, diagTitle);
    }
    const safeContent = escHtml(rawCode);
    const safeTitle = escHtml(diagTitle);
    const wrapperClass = model.direction === 'auto' ? 'code-wrap diagram diagram-auto' : 'code-wrap diagram';
    const labelsJson = escHtml(JSON.stringify(model.labels));
    const dirOutAttr = dirAttr ? ` data-direction="${escHtml(dirAttr)}"` : '';
    const rawOutAttr = safeRawAttr ? ` data-raw="${safeRawAttr}"` : '';
    const chrome = includeChrome ? buildGraphicChrome(safeTitle, true) : '';
    return (
      `<div class="${wrapperClass}" data-title="${safeTitle}"${dirOutAttr}${rawOutAttr} data-labels="${labelsJson}">` +
      chrome +
      `<pre><code class="language-diagram">${safeContent}</code></pre>` +
      `<div class="diagram-render">${svg}</div>` +
      `</div>`
    );
  } catch (err) {
    warnings.push(`diagram render failed: ${toErrorMessage(err)}`);
    return null;
  }
}
