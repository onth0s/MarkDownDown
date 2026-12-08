/**
 * Pipe-table DSL parser.
 *
 * Splits GFM-style pipe rows while respecting backslash escapes, inline code
 * spans, and `[[wikilink|display]]` syntax, recording source offsets for
 * search-match highlighting.
 */

export interface TableModel {
  headers: string[];
  headerOrds: number[];
  rows: string[][];
  rowOrds: number[][];
  labels: Array<{ text: string; offset: number; ord: number }>;
}

interface SplitCell {
  text: string;
  start: number;
  end: number;
}

function splitCells(line: string): SplitCell[] {
  interface Seg {
    cooked: string;
    start: number;
    end: number;
  }
  const segs: Seg[] = [];
  let cooked = '';
  let segStart = 0;
  let codeLen = 0; // 0 = outside code; otherwise the opening backtick run length
  let inWikilink = false; // true while inside [[...]]
  let i = 0;
  const pushSeg = (end: number): void => {
    segs.push({ cooked, start: segStart, end });
    cooked = '';
    segStart = end + 1;
  };
  while (i < line.length) {
    const ch = line[i];
    if (codeLen > 0) {
      if (ch === '`') {
        let j = i;
        while (j < line.length && line[j] === '`') j++;
        cooked += line.slice(i, j);
        if (j - i === codeLen) codeLen = 0;
        i = j;
        continue;
      }
      cooked += ch;
      i++;
      continue;
    }
    if (ch === '\\' && i + 1 < line.length && (line[i + 1] === '|' || line[i + 1] === '\\' || line[i + 1] === '`' || line[i + 1] === '[')) {
      cooked += line[i + 1];
      i += 2;
      continue;
    }
    if (ch === '`') {
      let j = i;
      while (j < line.length && line[j] === '`') j++;
      codeLen = j - i;
      cooked += line.slice(i, j);
      i = j;
      continue;
    }
    if (ch === '[' && i + 1 < line.length && line[i + 1] === '[') {
      inWikilink = true;
      cooked += '[[';
      i += 2;
      continue;
    }
    if (inWikilink && ch === ']' && i + 1 < line.length && line[i + 1] === ']') {
      inWikilink = false;
      cooked += ']]';
      i += 2;
      continue;
    }
    if (ch === '|' && !inWikilink) {
      pushSeg(i);
      i++;
      continue;
    }
    cooked += ch;
    i++;
  }
  segs.push({ cooked, start: segStart, end: line.length });

  // Drop the empty outer segments produced by leading/trailing delimiters.
  if (segs.length > 1 && segs[0].start === 0 && segs[0].end === 0) segs.shift();
  const last = segs[segs.length - 1];
  if (segs.length > 1 && last && last.start === line.length && last.end === line.length) segs.pop();

  return segs.map((s) => {
    const raw = line.slice(s.start, s.end);
    const lead = raw.length - raw.trimStart().length;
    const trail = raw.length - raw.trimEnd().length;
    const start = s.start + lead;
    return { text: s.cooked.trim(), start, end: Math.max(start, s.end - trail) };
  });
}

function isSeparatorRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}

/** Parse a `table` DSL block into headers, rows, and label offsets. */
export function tableParse(source: string): TableModel {
  const model: TableModel = {
    headers: [],
    headerOrds: [],
    rows: [],
    rowOrds: [],
    labels: [],
  };

  let pos = 0;
  let ord = 0;
  let seenHeader = false;

  const pushLabel = (text: string, offset: number): number => {
    model.labels.push({ text, offset, ord: ord++ });
    return ord - 1;
  };

  const rawLines = source.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    const leadingWhitespaceLen = rawLine.search(/\S|$/);
    const off = pos + leadingWhitespaceLen;
    const lineEndMatch = source.slice(pos + rawLine.length).match(/^\r?\n/);
    const newlineLen = lineEndMatch ? lineEndMatch[0].length : 0;
    pos += rawLine.length + newlineLen;

    if (!trimmed || trimmed.toUpperCase().startsWith('TITLE:')) continue;
    const split = splitCells(trimmed);
    const cells = split.map((c) => c.text);
    if (!cells.length || isSeparatorRow(cells)) continue;

    const ords: number[] = split.map((c) => pushLabel(c.text, off + c.start));

    if (!seenHeader) {
      model.headers = cells;
      model.headerOrds = ords;
      seenHeader = true;
    } else {
      model.rows.push(cells);
      model.rowOrds.push(ords);
    }
  }

  return model;
}
