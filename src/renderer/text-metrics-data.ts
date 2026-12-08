/**
 * Static glyph advance tables (in em units) for Inter and system sans fallbacks,
 * used by server-side SVG text measurement.
 */

/** Inter regular advance widths, in em units, indexed by code unit. */
export const ADVANCE_EM: Record<string, number> = {
  ' ': 0.281, '!': 0.295, '"': 0.4, '#': 0.72, '$': 0.6, '%': 0.87, '&': 0.72,
  "'": 0.22, '(': 0.34, ')': 0.34, '*': 0.42, '+': 0.6, ',': 0.26, '-': 0.36,
  '.': 0.26, '/': 0.4,
  '0': 0.64, '1': 0.4, '2': 0.6, '3': 0.6, '4': 0.6, '5': 0.6, '6': 0.6, '7': 0.58,
  '8': 0.62, '9': 0.62,
  ':': 0.26, ';': 0.26, '<': 0.6, '=': 0.6, '>': 0.6, '?': 0.5, '@': 0.95,
  'A': 0.68, 'B': 0.65, 'C': 0.68, 'D': 0.71, 'E': 0.58, 'F': 0.56, 'G': 0.73,
  'H': 0.73, 'I': 0.29, 'J': 0.3, 'K': 0.65, 'L': 0.55, 'M': 0.92, 'N': 0.74,
  'O': 0.79, 'P': 0.63, 'Q': 0.79, 'R': 0.64, 'S': 0.6, 'T': 0.6, 'U': 0.72,
  'V': 0.66, 'W': 0.96, 'X': 0.64, 'Y': 0.61, 'Z': 0.6,
  '[': 0.32, '\\': 0.4, ']': 0.32, '^': 0.5, '_': 0.5, '`': 0.4,
  'a': 0.57, 'b': 0.6, 'c': 0.53, 'd': 0.6, 'e': 0.56, 'f': 0.35, 'g': 0.6,
  'h': 0.59, 'i': 0.25, 'j': 0.27, 'k': 0.55, 'l': 0.25, 'm': 0.9, 'n': 0.59,
  'o': 0.59, 'p': 0.6, 'q': 0.6, 'r': 0.39, 's': 0.5, 't': 0.36, 'u': 0.59,
  'v': 0.53, 'w': 0.79, 'x': 0.53, 'y': 0.53, 'z': 0.5,
  '{': 0.34, '|': 0.28, '}': 0.34, '~': 0.6,
};

/** Punctuation and symbols that are common in this DSL and not in ADVANCE_EM. */
export const SYMBOL_EM: Record<string, number> = {
  '\u00a0': 0.281, // nbsp
  '\u2013': 0.6, // en dash
  '\u2014': 1.0, // em dash - the title/subtitle separator
  '\u2018': 0.22, '\u2019': 0.22, // ' '
  '\u201c': 0.35, '\u201d': 0.35, // " "
  '\u2026': 1.0, // ...
  '\u2192': 1.0, // ->
  '\u00d7': 0.6, // multiplication sign
  '\u2264': 0.72, '\u2265': 0.72, // <= >=
  '\u2022': 0.5, // bullet
  '\u00b7': 0.31, // middle dot
  '\u00a9': 0.76, // (c)
  '\u2032': 0.22, '\u2033': 0.4, // primes
};

/** Em width used for any glyph with no measured advance (CJK, emoji, ...). */
export const FULL_EM = 1.0;

/** Inter Bold runs a little wider than Regular; strongest on lowercase. */
export const BOLD_SCALE_LOWER = 1.075;
export const BOLD_SCALE_UPPER = 1.02;
export const BOLD_SCALE_OTHER = 1.05;

/** Advance width of the monospace stack used for `code` spans. */
export const MONO_EM = 0.6;
