/**
 * Template assembler.
 * Reads shell.html, injects {{placeholders}}, and handles --single vs --split.
 */
import crypto from 'node:crypto';
import { loadTemplate, substituteTokens } from '../util/template-loader.js';
import { hexToHsl, hslToHex } from '../util/color.js';
import { escHtml } from '../util/escape.js';
import { DEFAULT_ACCENT } from '../constants.js';
import { processLogo } from './logo.js';
import { minifyCss, minifyJs, minifyHtml } from '../util/minify.js';
import { extractProse } from './html-extract.js';
import { pruneSkeleton, serializeSkeletonPayload, type Skeleton } from './skeleton/index.js';

function escapeInlineTagClose(content: string, tagName: 'script' | 'style'): string {
  const re = new RegExp(`</(${tagName})`, 'gi');
  return content.replace(re, '<\\/$1');
}

export interface AssembleOptions {
  title: string;
  metaDescription: string;
  css: string;
  js: string;
  body: string;
  hero?: string;
  outputMode: 'single' | 'split';
  cssHref?: string;
  jsSrc?: string;
  customCss?: string;
  customJs?: string;
  accent?: string;
  theme?: 'dark' | 'light';
  minify?: boolean;
  logoSvg?: string;
  faviconHref?: string;
  /**
   * Source skeleton for the in-document download button. Serialized into the
   * artifact AFTER minification, pruned to the slots the DOM cannot reproduce,
   * so the payload never carries a second copy of the document text.
   */
  skeleton?: Skeleton;
  /** Original filename, used as the download's suggested name. */
  sourceName?: string;
}

export function assembleHtml(opts: AssembleOptions): string {
  const template = loadTemplate('shell.html');

  // Initial theme
  const initialTheme = opts.theme === 'light' ? 'light' : 'dark';

  // Logo and favicon injection
  const effectiveAccent = opts.accent ?? DEFAULT_ACCENT;
  let faviconHref = opts.faviconHref;
  let logoMarkup = opts.logoSvg;
  if (!faviconHref || !logoMarkup) {
    const defaultProcessed = processLogo(undefined, effectiveAccent);
    faviconHref = faviconHref ?? defaultProcessed.faviconHref;
    logoMarkup = logoMarkup ?? defaultProcessed.navbarLogo;
  }

  // If logoMarkup contains static {L_xx} placeholders, populate them with the initial accent
  if (logoMarkup.includes('{L_')) {
    const [targetH, targetS] = hexToHsl(effectiveAccent);
    logoMarkup = logoMarkup.replace(/\{L_(\d+)\}/g, (_, l) => hslToHex(targetH, targetS, parseInt(l, 10)));
  }

  const skeleton = opts.skeleton;
  const skeletonNonce = skeleton !== undefined ? `__MDD_SKEL_${crypto.randomBytes(6).toString('hex')}__` : '';

  const vars: Record<string, string | (() => string)> = {
    'data-theme="dark"': `data-theme="${initialTheme}"`,
    '{{title}}': () => escHtml(opts.title),
    '{{meta_description}}': () => escHtml(opts.metaDescription),
    '{{favicon_href}}': () => escHtml(faviconHref),
    '{{logo_svg}}': () => logoMarkup,
    '{{hero}}': () => opts.hero ?? '',
    '{{body}}': () => opts.body,
  };

  if (skeleton !== undefined) {
    vars['MDD_SKELETON_PAYLOAD_TOKEN'] = skeletonNonce;
  } else {
    vars['<script type="application/json" id="mdd-skeleton">MDD_SKELETON_PAYLOAD_TOKEN</script>'] = '';
  }

  if (opts.outputMode === 'single') {
    let css = opts.css;
    if (opts.customCss) css += '\n' + opts.customCss;
    let js = opts.js;
    if (opts.customJs) js += '\n' + opts.customJs;

    if (opts.minify === true) {
      css = minifyCss(css);
      js = minifyJs(js);
    }

    vars['<!-- SPLIT_LINK_CSS -->\n'] = '';
    vars['<!-- SPLIT_LINK_CSS -->'] = '';
    vars['<!-- SPLIT_SCRIPT_SRC -->\n'] = '';
    vars['<!-- SPLIT_SCRIPT_SRC -->'] = '';
    vars['{{css}}'] = () => escapeInlineTagClose(css, 'style');
    vars['{{js}}'] = () => escapeInlineTagClose(js, 'script');
  } else {
    vars['<!-- SPLIT_LINK_CSS -->'] = `\n<link rel="stylesheet" href="${escHtml(opts.cssHref ?? 'style.css')}">`;
    vars['<!-- SPLIT_SCRIPT_SRC -->'] = `\n<script src="${escHtml(opts.jsSrc ?? 'app.js')}"></script>`;
    vars['<style>{{css}}</style>'] = '';
    vars['<script>{{js}}</script>'] = '';
  }

  let html = substituteTokens(template, vars);
  if (opts.minify === true) {
    html = minifyHtml(html);
  }

  // Serialize the download payload last, against the FINAL html. Prose runs are
  // read from the shipped markup (minifier included), so the pruned span set
  // reflects exactly what a browser will see on right-click.
  if (skeleton !== undefined) {
    const prose = extractProse(html);
    const pruned = pruneSkeleton(skeleton, prose);
    const payload = serializeSkeletonPayload(pruned, opts.sourceName ?? 'document.mdd');
    return html.replace(skeletonNonce, () => payload);
  }

  return html;
}
