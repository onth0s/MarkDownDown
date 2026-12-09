/**
 * Parameterized interactive JavaScript module.
 *
 * Returns the client-side JS with accent color and favicon substituted in.
 */
import { loadTemplate, substituteTokens } from '../util/template-loader.js';
import { safeJsonForScript } from '../util/escape.js';
import { isValidHex } from '../util/color.js';
import { CompileError } from '../util/error.js';
import { DEFAULT_FAVICON_TEMPLATE } from './logo.js';
import { computeLuminosityParams, type LuminosityParams } from './css.js';
import { SKELETON } from '../constants.js';

export interface BuildJsOptions {
  accent: string;
  routes?: Record<string, string>;
  faviconTemplate?: string;
  palette?: LuminosityParams;
  theme?: string;
}

export function buildJs(opts: BuildJsOptions): string {
  const {
    accent,
    routes = {},
    faviconTemplate = DEFAULT_FAVICON_TEMPLATE,
    palette = computeLuminosityParams(),
    theme = 'dark',
  } = opts;

  if (!isValidHex(accent)) {
    throw new CompileError(`Invalid accent color "${accent}".`);
  }

  const clientPalette = {
    darkBg: palette.darkBg,
    darkSurface: palette.darkSurface,
    darkBgMix: `${palette.darkBgMixPct}%`,
    darkBgTint: `${palette.darkTintPct}%`,
    darkSurfMix: `${palette.darkSurfaceMixPct}%`,
    darkSurfTint: `${palette.darkSurfaceTintPct}%`,
    lightBg: palette.lightBg,
    lightSurface: palette.lightSurface,
    lightBgMix: `${palette.lightBgMixPct}%`,
    lightBgTint: `${palette.lightTintPct}%`,
    lightSurfMix: `${palette.lightSurfaceMixPct}%`,
    lightSurfTint: `${palette.lightSurfaceTintPct}%`,
  };

  return substituteTokens(loadTemplate('app.js'), {
    __ACCENT__: () => safeJsonForScript(accent),
    __THEME__: () => safeJsonForScript(theme),
    __FAVICON__: () => safeJsonForScript(faviconTemplate),
    __ROUTES__: () => safeJsonForScript(routes),
    __PALETTE__: () => safeJsonForScript(clientPalette),
    __SKELETON_PROSE_SLOT__: String(SKELETON.PROSE),
    __SKELETON_SKIP_RUN__: String(SKELETON.SKIP_RUN),
    __SKELETON_SKIPPED_TAGS__: () => safeJsonForScript(Object.fromEntries(SKELETON.SKIPPED_TAGS.map(t => [t, 1]))),
  });
}

