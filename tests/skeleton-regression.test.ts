import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../src/compile.js';
import { createMarkdownParser } from '../src/parser/markdown.js';
import { checkRoundTrip } from '../src/pipeline/check/index.js';
import type { Options } from '../src/types.js';

describe('skeleton & roundtrip regression suite (GMRTI audit fixes)', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-skel-reg-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function verifyByteExactRoundTrip(source: string): void {
    const inputFile = path.join(tmpDir, 'doc.mdd');
    const outputPath = path.join(tmpDir, 'doc.html');
    fs.writeFileSync(inputFile, source, 'utf8');

    const opts: Options = {
      inputFile,
      outputPath,
      outputMode: 'single',
      assetsDir: tmpDir,
      title: 'Test',
      accent: '#3b82f6',
      noDiagrams: false,
      noTables: false,
      verbose: false,
      minify: true,
    };

    const built = build(opts);
    const rt = checkRoundTrip({
      md: createMarkdownParser(),
      html: built.html,
      rawSource: source,
    });
    expect(rt.semanticEqual).toBe(true);
    expect(rt.byteEqual).toBe(true);
  }

  test('multi-line alert blockquote does not duplicate tail', () => {
    verifyByteExactRoundTrip([
      '# Title',
      '',
      '> [!EPISTEMIC POSTURE]',
      '> *This document is a test case. Every claim herein',
      '> is subject to refinement and must remain true under',
      '> reconstruction.*',
      '',
    ].join('\n'));
  });

  test('multi-line list item with inline and display KaTeX round-trips byte-exact', () => {
    verifyByteExactRoundTrip([
      '# Math in Lists',
      '',
      '- **Lag-Bounded Tracking Principle**: Equipping states with a',
      '  metric $d(A_{t+1}, A_t) \\in [0,',
      '  1]$',
      '  (measured as distance), the bound is:',
      '  $$\\limsup_{t \\to \\infty} d(A_{t+1}, A_t) \\le \\delta \\frac{1 - \\lambda}{\\lambda}$$',
      '',
    ].join('\n'));
  });

  test('softbreak between inline code/strong and indented continuation preserves exact spaces', () => {
    verifyByteExactRoundTrip([
      '# Softbreaks',
      '',
      '**1a.3** Transmission `[->inferential]`',
      '    requires *reconstruction* by the receiver.',
      '',
      '- **1a.5ii — Allegory**',
      '    `[ALLEGORY: BOUNDARY]` Two friends agree.',
      '',
    ].join('\n'));
  });

  test('heading with mirror-anchor-dot preserves exact slot/run alignment', () => {
    verifyByteExactRoundTrip([
      '### 2a — Structure `[STABLE]`',
      '`[PLAIN]` Body text with $H_s(S \\mid \\Pi, P)$ math.',
      '',
      '```mirror probe',
      'TITLE: Probe',
      'TARGET: [[2a — Structure]]',
      'PROBE: Question?',
      '[ ] Wrong',
      '[x] Right',
      'AUTHOR: Explanation.',
      '```',
      '',
    ].join('\n'));
  });
});
