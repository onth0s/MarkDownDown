/**
 * Pipeline stage: resolve frontmatter + CLI option overrides once.
 */
import type { Options, FrontmatterMeta } from '../types.js';
import { isValidHex, formatHexWithHash } from '../util/color.js';
import { CompileError } from '../util/error.js';

/** Merge frontmatter overrides onto CLI options and validate the accent color. */
export function resolveSettings(options: Options, meta: FrontmatterMeta): Options {
  const rawAccent = meta.accent ?? options.accent;
  if (!isValidHex(rawAccent)) {
    throw new CompileError(`Invalid accent color "${rawAccent}". Must be a valid 3- or 6-digit hex color (e.g. #3b82f6)`);
  }
  return {
    ...options,
    accent: formatHexWithHash(rawAccent),
    assetsDir: meta.assetsDir ?? options.assetsDir,
    theme: meta.theme ?? options.theme ?? 'dark',
    bgLum: meta.bgLum ?? options.bgLum,
    logo: meta.logo ?? options.logo,
    customCss: meta.customCss ?? options.customCss,
    customJs: meta.customJs ?? options.customJs,
  };
}
