import fs from 'node:fs';
import path from 'node:path';
import type { CliOptions, Options } from '../types.js';
import { DEFAULT_ACCENT } from '../constants.js';

/**
 * Auto-detect a single logo SVG in cwd or inputDir when `-L` is passed without an argument.
 */
export function resolveCliLogoPath(
  logoOpt: string | boolean | undefined,
  inputDir: string,
): { logoPath?: string; error?: string } {
  if (typeof logoOpt === 'string') {
    return { logoPath: path.resolve(process.cwd(), logoOpt) };
  }
  if (logoOpt === true) {
    const findSingleSvg = (dir: string): string | null => {
      try {
        const files = fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.svg'));
        if (files.length === 1) return path.join(dir, files[0]);
      } catch {
        // ignore
      }
      return null;
    };
    const cwdSvg = findSingleSvg(process.cwd());
    const inputDirSvg = findSingleSvg(inputDir);
    if (cwdSvg) return { logoPath: cwdSvg };
    if (inputDirSvg) return { logoPath: inputDirSvg };

    try {
      const cwdSvgs = fs.readdirSync(process.cwd()).filter(f => f.toLowerCase().endsWith('.svg'));
      if (cwdSvgs.length > 1) {
        return { error: 'Multiple .svg files found in working directory. Please specify path: -L <path>' };
      }
    } catch {
      // ignore
    }
    return { error: '-L flag passed with no argument, but no .svg file was found in working directory or input directory.' };
  }
  return {};
}

export function buildCompileOptions(
  inputFile: string,
  outputPath: string,
  outputMode: 'single' | 'split',
  opts: CliOptions,
): { options?: Options; error?: string } {
  const inputDir = path.dirname(inputFile);
  const stem = path.parse(inputFile).name;

  const assetsDir = opts.assetsDir
    ? path.resolve(process.cwd(), opts.assetsDir)
    : path.join(inputDir, 'assets');

  const { logoPath, error: logoErr } = resolveCliLogoPath(opts.logo, inputDir);
  if (logoErr) {
    return { error: logoErr };
  }

  return {
    options: {
      title: stem,
      assetsDir,
      accent: DEFAULT_ACCENT,
      logo: logoPath,
      inputFile,
      outputPath,
      outputMode,
      noDiagrams: opts.diagrams === false,
      noTables: opts.tables === false,
      verbose: opts.verbose,
      minify: opts.minify !== false,
      allowExternalPaths: opts.allowExternalPaths === true,
    },
  };
}
