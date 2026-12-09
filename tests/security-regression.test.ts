import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMarkdownParser } from '../src/parser/markdown.js';
import { createRenderContext } from '../src/parser/render-context.js';
import { parseFrontmatter } from '../src/parser/frontmatter.js';
import { processLogo } from '../src/renderer/logo.js';
import { buildJs } from '../src/renderer/js.js';
import { assembleHtml } from '../src/renderer/template.js';
import { build } from '../src/compile.js';

describe('Phase 1 security & critical regressions', () => {
  test('escapes unresolved wikilinks instead of emitting raw HTML', () => {
    const md = createMarkdownParser();
    const html = md.renderInline('See [[<script>alert(1)</script>]]', {});
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  test('blocks malicious subkind attribute injection on mirror fences', () => {
    const md = createMarkdownParser();
    const html = md.render('```mirror "><script>alert(1)</script>\nQ: Hi\nA: Hello\n```');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('data-subkind');
  });

  test('blocks data:text/html and control-char-smuggled javascript: links', () => {
    const md = createMarkdownParser();
    expect(md.validateLink('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(md.validateLink('\u0001javascript:alert(1)')).toBe(false);
    expect(md.validateLink('https://example.com')).toBe(true);
    expect(md.validateLink('./docs/guide.md')).toBe(true);
    expect(md.validateLink('#section')).toBe(true);
  });

  test('rejects external frontmatter paths by default and warns when overridden', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-fm-sec-'));
    try {
      const src = '---\ncustom_css: ../secret.css\n---\n\nHello';
      expect(() => parseFrontmatter(src, tmpDir, false)).toThrow(/--allow-external-paths/);

      const allowed = parseFrontmatter(src, tmpDir, true);
      expect(allowed.meta.customCss).toBe(path.resolve(tmpDir, '../secret.css'));
      expect(allowed.warnings.some((w) => /external path/i.test(w))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('mirror fences mentioning "diagram" are not rendered with graphic copy/download buttons', () => {
    const md = createMarkdownParser();
    const out = md.render('```mirror qa\nTITLE: Diagram meaning\nQ: What is diagram table?\nA: A block.\n```',
      createRenderContext({ mode: 'document' }),
    );
    expect(out).not.toContain('download-btn');
    expect(out).not.toContain('view-toggle-btn');
    expect(out).not.toContain('class="copy-btn"');
  });

  test('sanitizes custom SVG logos and preserves valid style="fill:..." syntax', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-logo-sec-'));
    try {
      const svgPath = path.join(tmpDir, 'bad.svg');
      fs.writeFileSync(
        svgPath,
        '<svg viewBox="0 0 100 100" onload="alert(1)"><script>alert(1)</script><rect style="fill:#3b82f6" width="10" height="10"/></svg>',
      );
      const res = processLogo(svgPath, '#ef4444');
      expect(res.navbarLogo).not.toContain('<script>');
      expect(res.navbarLogo).not.toContain('onload=');
      expect(res.navbarLogo).not.toContain('style="fill="');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('escapes </script> sequences in buildJs JSON payloads', () => {
    const js = buildJs({
      accent: '#3b82f6',
      routes: { intro: '</script><script>alert(1)</script>' },
    });
    expect(js).not.toContain('</script><script>');
    expect(js).toContain('\\u003c/script>');
  });

  test('buildJs replaces all __THEME__, __FAVICON__, and __ACCENT__ tokens', () => {
    const js = buildJs({
      accent: '#10b981',
      theme: 'light',
      faviconTemplate: '<svg></svg>',
    });
    expect(js).not.toMatch(/__(?:THEME|FAVICON|ACCENT|ROUTES)__/);
    expect(js).toContain('"light"');
    expect(js).toContain('"#10b981"');
  });

  test('assembleHtml prevents sequential template injection and </script> breakout', () => {
    const html = assembleHtml({
      title: 'Test {{js}}',
      metaDescription: 'desc',
      css: 'body{}',
      js: 'console.log(1);',
      body: '<p>Literal {{js}} and {{css}} and MDD_SKELETON_PAYLOAD_TOKEN</p>',
      outputMode: 'single',
      customCss: '/* </style><script>alert(1)</script> */',
      customJs: 'const s = "</script><script>alert(1)</script>";',
      minify: false,
    });
    expect(html).toContain('<p>Literal {{js}} and {{css}} and MDD_SKELETON_PAYLOAD_TOKEN</p>');
    expect(html).not.toContain('</style><script>alert(1)');
    expect(html).not.toContain('"</script><script>');
  });

  test('sanitizes SVG logos against style, SMIL, use, slash-separated handlers, and entity hrefs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-logo-xss-'));
    try {
      const svgPath = path.join(tmpDir, 'evil.svg');
      fs.writeFileSync(
        svgPath,
        '<svg viewBox="0 0 100 100"><style>*{background:red}</style><svg/onload="alert(1)"><animate attributeName="href" to="javascript:alert(1)"/><use href="&#106;avascript:alert(1)"/><rect width="10" height="10" fill="#3b82f6"/></svg></svg>',
      );
      const res = processLogo(svgPath, '#ef4444');
      expect(res.navbarLogo).not.toContain('<style');
      expect(res.navbarLogo).not.toContain('<animate');
      expect(res.navbarLogo).not.toContain('<use');
      expect(res.navbarLogo).not.toContain('onload');
      expect(res.navbarLogo).not.toContain('javascript:');
      expect(res.navbarLogo).toContain('<rect');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('malformed mirror block produces a warning instead of crashing compilation', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdpp-mirror-err-'));
    try {
      const inputPath = path.join(tmpDir, 'bad-mirror.mdd');
      const md = '# Intro\n\n```mirror probe\nTARGET: Intro\nPROBE: Missing aligned option\n[ ] Only unaligned\n```\n';
      fs.writeFileSync(inputPath, md, 'utf8');
      const res = build({
        inputFile: inputPath,
        outputPath: path.join(tmpDir, 'out.html'),
        outputMode: 'single',
        assetsDir: tmpDir,
        title: 'Bad Mirror',
        accent: '#3b82f6',
        noDiagrams: false,
        noTables: false,
        verbose: false,
        minify: false,
      });
      expect(res.warnings.some((w) => /mirror render failed/i.test(w))).toBe(true);
      expect(res.html).not.toContain('class="mirror-anchor-dot"');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
