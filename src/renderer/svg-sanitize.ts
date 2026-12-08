/**
 * SVG sanitization and inner-markup extraction for custom brand logos.
 */
import { htmlDecode } from '../util/escape.js';

const DANGEROUS_CONTAINER_TAGS = [
  'script',
  'style',
  'foreignobject',
  'animate',
  'animatetransform',
  'animatemotion',
  'set',
  'use',
  'image',
  'iframe',
  'object',
  'embed',
];

const ALLOWED_SVG_TAGS = new Set([
  'svg',
  'g',
  'defs',
  'symbol',
  'title',
  'desc',
  'path',
  'rect',
  'circle',
  'ellipse',
  'line',
  'polyline',
  'polygon',
  'text',
  'tspan',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
  'mask',
  'pattern',
]);

/** Strip unsafe tags, event handlers, external hrefs, and CSS urls from raw SVG markup. */
export function sanitizeSvgContent(svg: string): string {
  let cleaned = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '');

  for (const tag of DANGEROUS_CONTAINER_TAGS) {
    cleaned = cleaned
      .replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), '')
      .replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }

  cleaned = cleaned.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (_full, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_SVG_TAGS.has(tag)) return '';
    if (slash) return `</${rawTag}>`;

    const selfClosing = rawAttrs.trimEnd().endsWith('/');
    const attrSource = selfClosing ? rawAttrs.trimEnd().slice(0, -1) : rawAttrs;

    const safeAttrs: string[] = [];
    const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(attrSource)) !== null) {
      const attrName = m[1];
      const lowerName = attrName.toLowerCase();
      if (lowerName.startsWith('on')) continue;

      const val = m[2] ?? m[3] ?? m[4] ?? '';
      if (lowerName === 'href' || lowerName === 'xlink:href') {
        const decoded = [...htmlDecode(val)].filter((ch) => ch.charCodeAt(0) > 0x20).join('');
        if (!decoded.startsWith('#')) continue;
      }

      if (lowerName === 'style') {
        const sanitizedStyle = val.replace(/url\s*\([^)]*\)/gi, '').replace(/expression\s*\([^)]*\)/gi, '');
        const q = m[3] !== undefined && m[2] === undefined ? "'" : '"';
        safeAttrs.push(`${attrName}=${q}${sanitizedStyle}${q}`);
        continue;
      }

      if (m[2] !== undefined) safeAttrs.push(`${attrName}="${m[2]}"`);
      else if (m[3] !== undefined) safeAttrs.push(`${attrName}='${m[3]}'`);
      else if (m[4] !== undefined) safeAttrs.push(`${attrName}="${m[4]}"`);
      else safeAttrs.push(attrName);
    }

    const attrStr = safeAttrs.length > 0 ? ' ' + safeAttrs.join(' ') : '';
    return `<${rawTag}${attrStr}${selfClosing ? '/' : ''}>`;
  });

  return cleaned;
}

/** Extract the inner elements of an `<svg>...</svg>` wrapper. */
export function extractSvgInner(rawSvg: string): string {
  const openMatch = rawSvg.match(/<svg\b[^>]*>/i);
  if (!openMatch || openMatch.index === undefined) return rawSvg;
  const start = openMatch.index + openMatch[0].length;
  const closeIdx = rawSvg.toLowerCase().lastIndexOf('</svg>');
  if (closeIdx <= start) return rawSvg.slice(start);
  return rawSvg.slice(start, closeIdx);
}
