/**
 * Pipe-table → SVG renderer (server-side, no DOM).
 *
 * Cell text is measured with the shared calibrated metrics in `text-metrics.ts`
 * and wrapped inside a bounded column, so one long cell can no longer stretch
 * the table past the reading column.
 */
import { escHtml as esc } from '../util/escape.js';
import { TABLE as C } from '../constants.js';
import { parseInlineMarkdown, renderSpansTspans, type FormattedSpan } from './inline-markdown.js';
import { widestSpans, wrapSpansToWidth } from './text-metrics.js';
import { BASELINE_RATIO, round1, scaleFloorStyle, SVG_NS as NS } from './svg-helpers.js';
import { tableParse, type TableModel } from './table-parse.js';

export { tableParse, type TableModel };

/** One laid-out cell: its wrapped lines and the width they need. */
interface CellLayout {
  /** Wrapped lines as pre-parsed spans, so formatting survives wrap points. */
  lines: FormattedSpan[][];
  /** Measured width of the widest line, excluding cell padding. */
  width: number;
  lineH: number;
}

export type LinkResolver = (target: string, display: string) => { href: string } | null;

/**
 * Wrap a cell's text to the bounded column width.
 *
 * Previously a cell was measured with a flat per-character rate and never
 * wrapped, so a single long cell set the width of the whole table and pushed the
 * SVG past the reading column.
 */
function layoutCell(text: string, bold: boolean, linkResolver?: LinkResolver): CellLayout {
  const size = bold ? C.HEAD_FONT_SIZE : C.FONT_SIZE;
  const lineH = bold ? C.HEAD_LINE_H : C.LINE_H;
  const maxTextW = Math.max(24, C.MAX_COL_TEXT_W - C.PADX * 2);
  // Parse before wrapping: a span split across lines keeps its formatting on
  // every fragment instead of being re-parsed (and lost) per line.
  const lines = wrapSpansToWidth(parseInlineMarkdown(text, { linkResolver }), size, maxTextW, { bold });
  const width = widestSpans(lines, size, { bold });
  return { lines, width: Math.ceil(width), lineH };
}

/** Height a cell needs for its content, never below the minimum row height. */
function cellHeight(layout: CellLayout, minH: number): number {
  return Math.max(minH, layout.lines.length * layout.lineH + C.PADV * 2);
}

/**
 * Baseline Y for the first line of a vertically centred block of `lines`.
 *
 * The `dy` chain on the tspans steps by the full line height, so the first
 * baseline has to sit a little below the visual centre of its own line box or
 * the whole block reads as sitting too high in its cell.
 */
function firstBaseline(cellTop: number, cellH: number, layout: CellLayout, fontSize: number): string {
  const blockH = layout.lines.length * layout.lineH;
  return round1(cellTop + (cellH - blockH) / 2 + layout.lineH * 0.5 + fontSize * BASELINE_RATIO);
}

// ── SVG Builder ───────────────────────────────────────────────────────────────

function renderCellSvg(params: {
  x: number;
  y: number;
  w: number;
  h: number;
  layout: CellLayout;
  ord: number;
  isHeader: boolean;
}): string {
  const { x, y, w, h, layout, ord, isHeader } = params;
  const fontSize = isHeader ? C.HEAD_FONT_SIZE : C.FONT_SIZE;
  const rectClass = isHeader ? 'tbl-head-bg' : 'tbl-cell-bg';
  const textClass = isHeader ? 'tbl-head-text' : 'tbl-cell-text';
  const weightAttr = isHeader ? ' font-weight="700"' : '';
  const ordAttr = ord >= 0 ? ` data-label-ord="${ord}"` : '';
  const tspans = layout.lines
    .map(
      (line, i) =>
        `<tspan x="${x + C.PADX}" dy="${i === 0 ? 0 : layout.lineH}">` +
        renderSpansTspans(line, {
          codeClass: 'tbl-code-span',
          strikeClass: 'tbl-strike-span',
          ...(isHeader ? { parentBold: true } : {}),
        }) +
        `</tspan>`,
    )
    .join('');
  return (
    `<g class="tcell"${ordAttr}>` +
    `<rect class="${rectClass}" x="${x}" y="${y}" width="${w}" height="${h}"/>` +
    `<text class="${textClass}" x="${x + C.PADX}" y="${firstBaseline(y, h, layout, fontSize)}" ` +
    `font-size="${fontSize}"${weightAttr}>${tspans}</text>` +
    `</g>`
  );
}

export function tableBuildSvg(model: TableModel, title: string, linkResolver?: LinkResolver): string {
  const colCount = Math.max(model.headers.length, ...model.rows.map((r) => r.length));
  if (colCount === 0) {
    return `<svg class="table-svg" viewBox="0 0 0 0" width="0" height="0" role="img" aria-label="${esc(title)}" xmlns="${NS}"></svg>`;
  }

  // Lay every cell out first, so column widths and row heights both derive from
  // one measurement pass and stay consistent with each other.
  const headLayouts: CellLayout[] = [];
  for (let c = 0; c < colCount; c++) {
    headLayouts.push(
      model.headers[c]
        ? layoutCell(model.headers[c], true, linkResolver)
        : { lines: [], width: 0, lineH: C.HEAD_LINE_H }
    );
  }
  const bodyLayouts: CellLayout[][] = model.rows.map((row) => {
    const line: CellLayout[] = [];
    for (let c = 0; c < colCount; c++) {
      line.push(
        row[c] ? layoutCell(row[c], false, linkResolver) : { lines: [], width: 0, lineH: C.LINE_H }
      );
    }
    return line;
  });

  const colW: number[] = [];
  for (let c = 0; c < colCount; c++) {
    let w = headLayouts[c].width;
    for (const row of bodyLayouts) w = Math.max(w, row[c].width);
    colW[c] = w + C.PADX * 2;
  }

  // A row grows to fit the tallest cell in it, so wrapped content is never
  // drawn on top of the next row.
  let headH: number = C.HEAD_H;
  for (const l of headLayouts) headH = Math.max(headH, cellHeight(l, C.HEAD_H));
  const rowH: number[] = bodyLayouts.map((row) => {
    let h: number = C.ROW_H;
    for (const l of row) h = Math.max(h, cellHeight(l, C.ROW_H));
    return h;
  });

  let x = C.PAD;
  const colX = colW.map((w) => { const v = x; x += w; return v; });
  const gridW = x + C.PAD;

  let y = C.PAD;
  const headY = y;
  y += headH;
  const rowY: number[] = [];
  for (let r = 0; r < model.rows.length; r++) { rowY.push(y); y += rowH[r]; }
  const gridH = y + C.PAD;

  let headCells = '';
  for (let c = 0; c < colCount; c++) {
    headCells += renderCellSvg({
      x: colX[c],
      y: headY,
      w: colW[c],
      h: headH,
      layout: headLayouts[c],
      ord: model.headerOrds[c] ?? -1,
      isHeader: true,
    });
  }

  let bodyCells = '';
  model.rows.forEach((_row, r) => {
    const ry = rowY[r];
    const h = rowH[r];
    for (let c = 0; c < colCount; c++) {
      bodyCells += renderCellSvg({
        x: colX[c],
        y: ry,
        w: colW[c],
        h,
        layout: bodyLayouts[r][c],
        ord: model.rowOrds[r][c] ?? -1,
        isHeader: false,
      });
    }
  });

  let grid = '';
  const lastX = colX[colCount - 1] + colW[colCount - 1];
  for (let c = 1; c < colCount; c++) {
    grid += `<line class="tbl-grid" x1="${colX[c]}" y1="${headY}" x2="${colX[c]}" y2="${y}"/>`;
  }
  // Horizontal grid lines: top of header, bottom of header (top of row 0), bottom of each row
  grid += `<line class="tbl-grid" x1="${C.PAD}" y1="${headY}" x2="${lastX}" y2="${headY}"/>`;
  for (let r = 0; r < model.rows.length; r++) {
    grid += `<line class="tbl-grid" x1="${C.PAD}" y1="${rowY[r]}" x2="${lastX}" y2="${rowY[r]}"/>`;
  }
  grid += `<line class="tbl-grid" x1="${C.PAD}" y1="${y}" x2="${lastX}" y2="${y}"/>`;

  return (
    `<svg class="table-svg" viewBox="0 0 ${gridW} ${gridH}" width="${gridW}" height="${gridH}"` +
    `${scaleFloorStyle(gridW, C.MIN_SCALE)} ` +
    `role="img" aria-label="${esc(title)}" xmlns="${NS}">` +
    headCells + bodyCells + grid +
    `</svg>`
  );
}
