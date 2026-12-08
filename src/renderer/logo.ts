/**
 * Brand logo and favicon processor for Markdown++.
 * Handles default SVG logo, custom SVG recoloring, and raster image logos.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { ProcessedLogo } from '../types.js';
import { LOGO, DEFAULT_ACCENT } from '../constants.js';
import { darkenHex, getContrastFg, parseAnyColor, hexToHsl, hslToHex, isValidHex, formatHexWithHash } from '../util/color.js';
import { escHtml, htmlDecode } from '../util/escape.js';
import { getMime } from '../util/mime.js';
import { CompileError } from '../util/error.js';

const VIEWBOX_RE = /^-?\d+(?:\.\d+)?(?:\s+-?\d+(?:\.\d+)?){3}$/;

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

function sanitizeSvgContent(svg: string): string {
  let cleaned = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<\?[\s\S]*?\?>/g, '');

  for (const tag of DANGEROUS_CONTAINER_TAGS) {
    cleaned = cleaned
      .replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), '')
      .replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }

  // Strip disallowed tags while keeping safe SVG elements and filtering their attributes
  cleaned = cleaned.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g, (full, slash: string, rawTag: string, rawAttrs: string) => {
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

function extractSvgInner(rawSvg: string): string {
  const openMatch = rawSvg.match(/<svg\b[^>]*>/i);
  if (!openMatch || openMatch.index === undefined) return rawSvg;
  const start = openMatch.index + openMatch[0].length;
  const closeIdx = rawSvg.toLowerCase().lastIndexOf('</svg>');
  if (closeIdx <= start) return rawSvg.slice(start);
  return rawSvg.slice(start, closeIdx);
}

export type { ProcessedLogo };

/** Path / shape definition for the inline navbar SVG. */
export const DEFAULT_LOGO_PATHS: string =
  `<rect x="64" y="64" width="896" height="896" rx="220" fill="var(--accent)"/>` +
  `<text x="512" y="580" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="900" font-size="280" letter-spacing="-0.04em" fill="var(--accent-fg)">MDD</text>`;

/** Favicon SVG template with {accent}, {accentDark}, and {accentFg} placeholders. */
export const DEFAULT_FAVICON_TEMPLATE: string =
  `<svg viewBox="0 0 1024 1024" width="64" height="64" fill="none" xmlns="http://www.w3.org/2000/svg">` +
  `<rect x="64" y="64" width="896" height="896" rx="220" fill="{accent}"/>` +
  `<text x="512" y="580" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-weight="900" font-size="280" letter-spacing="-0.04em" fill="{accentFg}">MDD</text>` +
  `</svg>`;

/**
 * Process custom logo file (SVG or image) or fall back to default logo.
 */
export function processLogo(logoPath?: string, rawAccent = DEFAULT_ACCENT, warnings?: string[]): ProcessedLogo {
  if (!isValidHex(rawAccent)) {
    throw new CompileError(`Invalid accent color "${rawAccent}".`);
  }
  const accent = formatHexWithHash(rawAccent);
  const darkAccent = darkenHex(accent);

  if (!logoPath || !fs.existsSync(logoPath)) {
    if (logoPath && !fs.existsSync(logoPath) && warnings) {
      warnings.push(`Logo file not found: "${logoPath}" (falling back to default logo)`);
    }
    const fgAccent = getContrastFg(accent);
    const defaultNavLogo =
      `<svg class="brand-logo" aria-hidden="true" focusable="false" ` +
      `width="34.5" height="34.5" viewBox="0 0 1024 1024" ` +
      `fill="none" xmlns="http://www.w3.org/2000/svg">` +
      DEFAULT_LOGO_PATHS +
      `</svg>`;

    const faviconSvg = DEFAULT_FAVICON_TEMPLATE
      .replace(/\{accent\}/g, () => accent)
      .replace(/\{accentDark\}/g, () => darkAccent)
      .replace(/\{accentFg\}/g, () => fgAccent);

    return {
      navbarLogo: defaultNavLogo,
      faviconTemplate: DEFAULT_FAVICON_TEMPLATE,
      faviconHref: 'data:image/svg+xml,' + encodeURIComponent(faviconSvg),
    };
  }

  const ext = path.extname(logoPath).toLowerCase();

  // SVG Logo
  if (ext === '.svg') {
    const rawSvg = fs.readFileSync(logoPath, 'utf8').trim();

    // Extract viewBox or calculate from width / height attributes
    const viewBoxMatch = rawSvg.match(/viewBox=["']([^"']+)["']/i);
    let viewBox = viewBoxMatch ? viewBoxMatch[1].trim() : '';

    if (!viewBox || !VIEWBOX_RE.test(viewBox)) {
      const wMatch = rawSvg.match(/width=["'](\d+(?:\.\d+)?)["']/i);
      const hMatch = rawSvg.match(/height=["'](\d+(?:\.\d+)?)["']/i);
      if (wMatch && hMatch) {
        viewBox = `0 0 ${wMatch[1]} ${hMatch[1]}`;
      } else {
        viewBox = '0 0 1024 1024';
      }
    }

    // Extract inner content of the SVG tag, sanitize, and flatten whitespace/newlines
    const innerContent = sanitizeSvgContent(extractSvgInner(rawSvg))
      .replace(/\r?\n|\r/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const [targetH, targetS, targetL] = hexToHsl(accent);

    const attrColorRegex = /(fill|stroke|stop-color)\s*=\s*["']([^"']+)["']/gi;
    const stylePropRegex = /(fill|stroke|stop-color)\s*:\s*([^;"']+)/gi;

    // Lightness window in which a colour keeps its own tone. Outside it a colour
    // is an extreme -- a white knockout, a black shadow -- whose only job is to
    // contrast with the shapes it sits on.
    const MID_LO = LOGO.MID_LO;
    const MID_HI = LOGO.MID_HI;
    const KNOCKOUT_L = LOGO.KNOCKOUT_L;
    const SHADOW_L = LOGO.SHADOW_L;

    const sourceTones = new Set<number>();
    for (const m of innerContent.matchAll(attrColorRegex)) {
      const parsed = parseAnyColor(m[2]);
      if (parsed) sourceTones.add(parsed[2]);
    }
    for (const m of innerContent.matchAll(stylePropRegex)) {
      const parsed = parseAnyColor(m[2]);
      if (parsed) sourceTones.add(parsed[2]);
    }
    const multiTone = sourceTones.size > 1;

    // Mirrored verbatim in templates/app/01-core.js (resolveLogoLightness); the
    // two must stay identical or a runtime accent change re-collides the tones.
    const resolveLogoLightness = (l: number): number => {
      if (l > MID_LO && l < MID_HI) return l;
      if (!multiTone) return targetL;
      return l >= MID_HI ? KNOCKOUT_L : SHADOW_L;
    };

    // Helper to transform any color string
    const transformColor = (colorStr: string): { recoloredHex: string; lightness: number } | null => {
      const hsl = parseAnyColor(colorStr);
      if (!hsl) return null;
      const effectiveL = resolveLogoLightness(hsl[2]);

      return {
        recoloredHex: hslToHex(targetH, targetS, effectiveL),
        lightness: effectiveL,
      };
    };

    const recolorSvg = (src: string, dynamic: boolean): string => {
      let out = src.replace(/style\s*=\s*(["'])([\s\S]*?)\1/gi, (_m, q: string, styleBody: string) => {
        const replaced = styleBody.replace(stylePropRegex, (sm, prop: string, color: string) => {
          const res = transformColor(color);
          if (!res) return sm;
          return dynamic ? `${prop}:${`{L_${res.lightness}}`}` : `${prop}:${res.recoloredHex}`;
        });
        return `style=${q}${replaced}${q}`;
      });
      out = out.replace(attrColorRegex, (match, prop: string, color: string) => {
        const res = transformColor(color);
        if (!res) return match;
        return dynamic
          ? `${prop}="{L_${res.lightness}}"`
          : `${prop}="${res.recoloredHex}" data-l="${res.lightness}"`;
      });
      return out;
    };

    // Static recolored content for compile-time navbar
    const staticRecolored = recolorSvg(innerContent, false);

    // Dynamic template for runtime favicon (placeholders {L_xx})
    const dynamicTemplateContent = recolorSvg(innerContent, true);

    const safeViewBox = escHtml(viewBox);
    const navbarLogo =
      `<svg class="brand-logo" aria-hidden="true" focusable="false" ` +
      `width="34.5" height="34.5" viewBox="${safeViewBox}" ` +
      `fill="none" xmlns="http://www.w3.org/2000/svg">` +
      staticRecolored +
      `</svg>`;

    // Favicon template from normalized SVG (single line, safe for JS string embedding)
    const faviconTemplate =
      `<svg viewBox="${safeViewBox}" width="64" height="64" ` +
      `fill="none" xmlns="http://www.w3.org/2000/svg">` +
      dynamicTemplateContent +
      `</svg>`;

    const faviconSvg =
      `<svg viewBox="${safeViewBox}" width="64" height="64" ` +
      `fill="none" xmlns="http://www.w3.org/2000/svg">` +
      staticRecolored +
      `</svg>`;

    return {
      navbarLogo,
      faviconTemplate,
      faviconHref: 'data:image/svg+xml,' + encodeURIComponent(faviconSvg),
    };
  }

  // Raster Image Logo (PNG, JPG, WebP, GIF, etc.)
  const data = fs.readFileSync(logoPath);
  const mime = getMime(ext.slice(1)) || 'image/png';
  const dataUri = `data:${mime};base64,${data.toString('base64')}`;

  const navbarLogo = `<img class="brand-logo" src="${dataUri}" width="30" height="30" alt="Logo">`;

  return {
    navbarLogo,
    faviconTemplate: dataUri,
    faviconHref: dataUri,
  };
}
