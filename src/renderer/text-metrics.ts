/**
 * Calibrated text metrics for server-side SVG layout.
 *
 * The renderer emits SVG at compile time, with no access to a font file or a
 * layout engine, so node boxes and wrap points must be derived from a static
 * model of the font stack declared in `templates/style.css`:
 *
 *   Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
 *   "Segoe UI", sans-serif
 *
 * A flat "pixels per character" constant cannot work for a proportional face:
 * it over-measures lowercase prose by 30-55% (blowing node boxes out to ~2x and
 * wrapping far too early) while under-measuring runs of wide glyphs such as
 * ALL-CAPS titles, `M`/`W` and em-dashes. That under-estimate is what allowed
 * text to be laid out wider than the box that was sized to hold it.
 *
 * ADVANCE_EM below holds per-glyph advance widths in em units, taken from the
 * Inter metrics with the neighbouring system faces in mind. Ranges not listed
 * fall back through CLASS_EM and finally to a full-em box, which is the right
 * answer for CJK and for any glyph we have not measured.
 */
import { parseInlineMarkdown, type FormattedSpan } from './inline-markdown.js';
import {
  ADVANCE_EM,
  SYMBOL_EM,
  FULL_EM,
  BOLD_SCALE_LOWER,
  BOLD_SCALE_UPPER,
  BOLD_SCALE_OTHER,
  MONO_EM,
} from './text-metrics-data.js';

/** Bias every measurement slightly wide. Under-estimating causes visible
 *  overflow and viewBox clipping; over-estimating only costs a little air. */
const SAFETY = 1.03;

function isUpper(ch: string): boolean {
  return ch >= 'A' && ch <= 'Z';
}

function isLower(ch: string): boolean {
  return ch >= 'a' && ch <= 'z';
}

function glyphEm(ch: string): number {
  const direct = ADVANCE_EM[ch];
  if (direct !== undefined) return direct;
  const symbol = SYMBOL_EM[ch];
  if (symbol !== undefined) return symbol;
  return FULL_EM;
}

export interface MeasureOptions {
  /** Render at weight 700. */
  bold?: boolean;
  /** Italic does not change Inter's advances, but is accepted for completeness. */
  italic?: boolean;
  /** Measure against the monospace stack (used for `code` spans). */
  mono?: boolean;
  /** Skip the SAFETY bias. Intended for tests and for internal comparisons. */
  exact?: boolean;
}

function runWidth(text: string, size: number, bold: boolean, mono: boolean): number {
  let em = 0;
  for (const ch of text) {
    if (mono) {
      em += MONO_EM;
      continue;
    }
    const g = glyphEm(ch);
    if (bold) {
      if (isLower(ch)) em += g * BOLD_SCALE_LOWER;
      else if (isUpper(ch)) em += g * BOLD_SCALE_UPPER;
      else em += g * BOLD_SCALE_OTHER;
    } else {
      em += g;
    }
  }
  return em * size;
}

/**
 * Advance width of a plain string, in SVG user units.
 * `bold` may be tri-state: `undefined` means "inherit", which callers use when
 * measuring text that will be emitted inside an already-bold parent.
 */
export function measureText(text: string, size: number, opts: MeasureOptions = {}): number {
  if (!text) return 0;
  const raw = runWidth(text, size, !!opts.bold, !!opts.mono);
  return opts.exact ? raw : raw * SAFETY;
}

/** Advance width of pre-parsed spans, in SVG user units (before SAFETY bias). */
function spansWidth(spans: FormattedSpan[], size: number, parentBold: boolean): number {
  let total = 0;
  for (const span of spans) {
    // Italic does not change advances; only bold and the monospace family do.
    // Code is always measured bold monospace, matching the SVG it renders to.
    total += runWidth(span.text, size, !!(span.bold || span.code) || parentBold, !!span.code);
  }
  return total;
}

/**
 * Measure pre-parsed inline-Markdown spans, charging each at its own weight
 * and family. This is `measureInline` without the re-parse step, for callers
 * that wrap *after* parsing and must measure fragments of split spans.
 */
export function measureSpans(spans: FormattedSpan[], size: number, opts: MeasureOptions = {}): number {
  if (!spans.length) return 0;
  const total = spansWidth(spans, size, !!opts.bold);
  return opts.exact ? total : total * SAFETY;
}

/**
 * Measure a string that may contain inline Markdown (`**bold**`, `*italic*`,
 * `` `code` ``, `~~strike~~`), charging each span at its own weight and family.
 *
 * The previous implementation stripped the delimiters and measured the whole
 * line at the parent's weight, so a bold or monospace span inside a subtitle
 * was always under-measured and overflowed its box.
 */
export function measureInline(text: string, size: number, opts: MeasureOptions = {}): number {
  if (!text) return 0;
  return measureSpans(parseInlineMarkdown(text), size, opts);
}

/**
 * Word-wrap `text` so that every produced line measures no wider than `maxW`.
 *
 * Words longer than `maxW` are hard-broken at character granularity. This is
 * what makes the `MAX_W` node clamp safe: previously an over-long single token
 * was returned verbatim, the measured width was then clamped away, and the
 * resulting text was drawn wider than its own node and clipped by the viewBox.
 */
export function wrapToWidth(text: string, size: number, maxW: number, opts: MeasureOptions = {}): string[] {
  const source = String(text ?? '').trim();
  if (!source) return [];
  const wrapped = wrapSpansToWidth([{ text: source }], size, maxW, opts);
  return wrapped.map((line) => line.map((s) => s.text).join(''));
}

/** Widest line of an already-wrapped block, in SVG user units. */
export function widestLine(lines: string[], size: number, opts: MeasureOptions = {}): number {
  let max = 0;
  for (const line of lines) {
    const w = measureInline(line, size, opts);
    if (w > max) max = w;
  }
  return max;
}

/** Widest line of an already-wrapped span block, in SVG user units. */
export function widestSpans(lines: FormattedSpan[][], size: number, opts: MeasureOptions = {}): number {
  let max = 0;
  for (const line of lines) {
    const w = measureSpans(line, size, opts);
    if (w > max) max = w;
  }
  return max;
}

/** One character with the inline-Markdown flags of the span it came from. */
interface StyledChar {
  ch: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
  strike: boolean;
  href?: string;
  isWikilink?: boolean;
}

/**
 * Word-wrap pre-parsed spans so every produced line measures no wider than
 * `maxW`, keeping each fragment's formatting.
 *
 * This is `wrapToWidth` for callers that parse *before* wrapping: a span may
 * be split across lines (or hard-broken mid-token) and every fragment retains
 * the span's flags, so rendering the lines never drops code/bold/italic/strike
 * the way re-parsing each wrapped line does. For text without formatting the
 * break decisions and widths are identical to `wrapToWidth`.
 */
export function wrapSpansToWidth(
  spans: FormattedSpan[],
  size: number,
  maxW: number,
  opts: MeasureOptions = {},
): FormattedSpan[][] {
  const chars: StyledChar[] = [];
  for (const s of spans) {
    for (const ch of s.text) {
      chars.push({
        ch,
        bold: !!s.bold,
        italic: !!s.italic,
        code: !!s.code,
        strike: !!s.strike,
        href: s.href,
        isWikilink: s.isWikilink,
      });
    }
  }

  const words: StyledChar[][] = [];
  let word: StyledChar[] = [];
  for (const c of chars) {
    if (/\s/.test(c.ch)) {
      if (word.length) {
        words.push(word);
        word = [];
      }
      continue;
    }
    word.push(c);
  }
  if (word.length) words.push(word);
  if (!words.length) return [];

  const limit = Math.max(1, maxW);
  const parentBold = !!opts.bold;
  const charWidth = (c: StyledChar): number =>
    runWidth(c.ch, size, c.bold || c.code || parentBold, c.code);
  const biased = (raw: number): number => (opts.exact ? raw : raw * SAFETY);
  const widthOf = (cs: StyledChar[]): number => {
    let total = 0;
    for (const c of cs) total += charWidth(c);
    return biased(total);
  };
  // The single-space separator between words. It inherits the style of the
  // text before it, so a break inside a code span keeps a monospace space.
  const sepWidth = (prev: StyledChar | undefined): number =>
    biased(runWidth(' ', size, (prev?.bold || prev?.code || parentBold) ?? parentBold, !!prev?.code));

  const toSpans = (cs: StyledChar[]): FormattedSpan[] => {
    const out: FormattedSpan[] = [];
    for (const c of cs) {
      const last = out[out.length - 1];
      // Flags are optional on FormattedSpan, so normalize before comparing:
      // `undefined` and `false` both mean "off" and must merge.
      if (
        last &&
        !!last.bold === c.bold &&
        !!last.italic === c.italic &&
        !!last.code === c.code &&
        !!last.strike === c.strike &&
        last.href === c.href &&
        last.isWikilink === c.isWikilink
      ) {
        last.text += c.ch;
      } else {
        const span: FormattedSpan = { text: c.ch };
        if (c.bold) span.bold = true;
        if (c.italic) span.italic = true;
        if (c.code) span.code = true;
        if (c.strike) span.strike = true;
        if (c.href) span.href = c.href;
        if (c.isWikilink) span.isWikilink = true;
        out.push(span);
      }
    }
    return out;
  };

  const lines: StyledChar[][] = [];
  let current: StyledChar[] = [];
  let currentW = 0;

  const flush = (): void => {
    if (current.length) lines.push(current);
    current = [];
    currentW = 0;
  };

  for (const w of words) {
    const wW = widthOf(w);
    if (wW <= limit) {
      const prev = current.length ? current[current.length - 1] : undefined;
      const sep = prev ? sepWidth(prev) : 0;
      if (!prev || currentW + sep + wW <= limit) {
        if (prev) {
          current.push({
            ch: ' ',
            bold: prev.bold,
            italic: prev.italic,
            code: prev.code,
            strike: prev.strike,
            href: prev.href,
            isWikilink: prev.isWikilink,
          });
          currentW += sep;
        }
        current.push(...w);
        currentW += wW;
        continue;
      }
      flush();
      current = [...w];
      currentW = wW;
      continue;
    }

    // Over-long token: hard-break it so no line can exceed the limit.
    flush();
    let chunk: StyledChar[] = [];
    let chunkW = 0;
    for (const ch of w) {
      const cw = biased(charWidth(ch));
      if (chunk.length && chunkW + cw > limit) {
        lines.push(chunk);
        chunk = [ch];
        chunkW = cw;
      } else {
        chunk.push(ch);
        chunkW += cw;
      }
    }
    current = chunk;
    currentW = chunkW;
  }
  flush();

  const out = lines.map(toSpans);
  return out.length ? out : [[]];
}
