/**
 * Pipeline stage: assemble final HTML and write output.
 *
 * Generates hero section, CSS, JS, reads custom assets, assembles via
 * template, and writes to disk.
 */
import fs from 'node:fs';
import path from 'node:path';
import type MarkdownIt from 'markdown-it';
import type { Options, HeroMeta, CompileContext } from '../types.js';
import type { Skeleton } from '../renderer/skeleton/index.js';
import { buildCss, computeLuminosityParams } from '../renderer/css.js';
import { buildJs } from '../renderer/js.js';
import { assembleHtml } from '../renderer/template.js';
import { escHtml } from '../util/escape.js';
import { hexToRgb } from '../util/color.js';
import { toErrorMessage } from '../util/error.js';
import { processLogo } from '../renderer/logo.js';
import { readOptionalTextFile } from '../util/optional-file.js';
import { minifyCss, minifyJs } from '../util/minify.js';

/** Recursively copy a directory, skipping dotfiles and symlinks. */
function safeCopyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      safeCopyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function buildHeroHtml(
  hero: HeroMeta,
  title: string,
  md?: MarkdownIt,
): string {
  if (!hero.kicker && !hero.subtitle && !hero.pills?.length) return '';

  const renderInline = (str: string) => {
    if (!str) return '';
    return md ? md.renderInline(str) : escHtml(str);
  };

  let html = '<section class="hero">';
  if (hero.kicker) html += `<div class="kicker">${renderInline(hero.kicker)}</div>`;
  if (title) html += `<h1>${renderInline(title)}</h1>`;
  if (hero.subtitle) html += `<p>${renderInline(hero.subtitle)}</p>`;
  if (hero.pills?.length) {
    html += '<div class="meta">';
    for (const pill of hero.pills) {
      html += `<span class="pill">${renderInline(pill)}</span>`;
    }
    html += '</div>';
  }
  html += '</section>';
  return html;
}

export interface AssembledDocument {
  html: string;
  css: string;
  js: string;
  customCssContent?: string;
  customJsContent?: string;
  finalOutputFile: string;
  effectiveLogoPath?: string;
}

export interface AssembleDocumentParams {
  ctx: CompileContext;
  bodyHtml: string;
  mddSkeleton?: Skeleton;
  mddSourceName?: string;
  hasMath?: boolean;
}

export function assembleDocument(params: AssembleDocumentParams): AssembledDocument {
  const { ctx, bodyHtml, mddSkeleton, mddSourceName, hasMath = true } = params;
  const options = ctx.options;
  const meta = ctx.meta;
  const hero = ctx.hero;
  const title = ctx.title;
  const accent = ctx.accent;
  const headings = ctx.headings;
  const md = ctx.md;
  const warnings = ctx.warnings;

  const heroHtml = buildHeroHtml(hero, title, md);
  const accentRgb = hexToRgb(accent);

  const routes: Record<string, string> = Object.create(null);
  if (title) {
    routes['__doc-title__'] = title.length > 40 ? title.slice(0, 37) + '…' : title;
  }
  for (const h of headings) {
    if (!h.id) continue;
    const cleanText = h.text.replace(/<[^>]+>/g, '').replace(/[`*_~[\]]/g, '').trim();
    routes[h.id] = cleanText.length > 40 ? cleanText.slice(0, 37) + '…' : cleanText;
  }

  const effectiveLogoPath = meta.logo ?? options.logo;
  const processedLogo = processLogo(effectiveLogoPath, accent, warnings);

  const effectiveBgLum = meta.bgLum ?? options.bgLum;
  const lumParams = computeLuminosityParams(effectiveBgLum);
  const css = buildCss(accent, accentRgb, effectiveBgLum, hasMath);
  const js = buildJs({
    accent,
    routes,
    faviconTemplate: processedLogo.faviconTemplate,
    darkBg: lumParams.darkBg,
    darkSurface: lumParams.darkSurface,
    darkBgMix: `${lumParams.darkBgMixPct}%`,
    darkBgTint: `${lumParams.darkTintPct}%`,
    darkSurfMix: `${lumParams.darkSurfaceMixPct}%`,
    darkSurfTint: `${lumParams.darkSurfaceTintPct}%`,
    lightBg: lumParams.lightBg,
    lightSurface: lumParams.lightSurface,
    lightBgMix: `${lumParams.lightBgMixPct}%`,
    lightBgTint: `${lumParams.lightTintPct}%`,
    lightSurfMix: `${lumParams.lightSurfaceMixPct}%`,
    lightSurfTint: `${lumParams.lightSurfaceTintPct}%`,
    theme: meta.theme ?? options.theme ?? 'dark',
  });

  const customCssContent = readOptionalTextFile(meta.customCss, 'custom CSS file', warnings);
  const customJsContent = readOptionalTextFile(meta.customJs, 'custom JS file', warnings);

  const effectiveTheme = meta.theme ?? options.theme ?? 'dark';

  const html = assembleHtml({
    title,
    metaDescription: title,
    css,
    js,
    body: bodyHtml,
    hero: heroHtml,
    outputMode: options.outputMode,
    cssHref: 'style.css',
    jsSrc: 'app.js',
    customCss: customCssContent,
    customJs: customJsContent,
    accent,
    theme: effectiveTheme,
    minify: options.minify,
    logoSvg: processedLogo.navbarLogo,
    faviconHref: processedLogo.faviconHref,
    skeleton: mddSkeleton,
    sourceName: mddSourceName,
  });

  const outFile = options.outputPath.endsWith('.html')
    ? options.outputPath
    : options.outputPath + '.html';
  const finalOutputFile = options.outputMode === 'single' ? outFile : options.outputPath;

  return {
    html,
    css,
    js,
    customCssContent,
    customJsContent,
    finalOutputFile,
    effectiveLogoPath,
  };
}

export function writeOutput(
  options: Options,
  assembled: AssembledDocument,
  assetsDir: string,
  warnings: string[],
): number {
  let finalSize = Buffer.byteLength(assembled.html, 'utf8');

  if (options.outputMode === 'single') {
    fs.mkdirSync(path.dirname(assembled.finalOutputFile), { recursive: true });
    fs.writeFileSync(assembled.finalOutputFile, assembled.html, 'utf8');
    if (options.verbose) process.stderr.write(`Written: ${assembled.finalOutputFile}\n`);
  } else {
    const outDir = options.outputPath;
    fs.mkdirSync(outDir, { recursive: true });
    const stem = path.basename(options.inputFile, path.extname(options.inputFile));
    const htmlPath = path.join(outDir, `${stem}.html`);
    const cssPath = path.join(outDir, 'style.css');
    const jsPath = path.join(outDir, 'app.js');
    const rawCss = assembled.customCssContent ? `${assembled.css}\n${assembled.customCssContent}` : assembled.css;
    const rawJs = assembled.customJsContent ? `${assembled.js}\n${assembled.customJsContent}` : assembled.js;
    const outCss = options.minify === true ? minifyCss(rawCss) : rawCss;
    const outJs = options.minify === true ? minifyJs(rawJs) : rawJs;
    fs.writeFileSync(htmlPath, assembled.html, 'utf8');
    fs.writeFileSync(cssPath, outCss, 'utf8');
    fs.writeFileSync(jsPath, outJs, 'utf8');
    finalSize =
      Buffer.byteLength(assembled.html, 'utf8') +
      Buffer.byteLength(outCss, 'utf8') +
      Buffer.byteLength(outJs, 'utf8');

    if (fs.existsSync(assetsDir)) {
      const destAssets = path.join(outDir, 'assets');
      try {
        safeCopyDir(assetsDir, destAssets);
      } catch (err) {
        warnings.push(`Failed to copy assets: ${toErrorMessage(err)}`);
      }
    }
    if (options.verbose) process.stderr.write(`Written: ${outDir}\n`);
  }

  return finalSize;
}


