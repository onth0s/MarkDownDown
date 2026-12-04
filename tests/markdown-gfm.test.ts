import { createMarkdownParser } from '../src/parser/markdown.js';
import { parseFrontmatter } from '../src/parser/frontmatter.js';

const render = (src: string) => createMarkdownParser().render(src);

describe('GFM passthrough & LaTeX', () => {
  test('LaTeX $...$ renders with KaTeX math', () => {
    const html = render('Lisa Smith Kilpela, Ph.D. $^a$');
    expect(html).toContain('class="katex"');
  });
  test('Escaped \\$...\\$ remains literal text, not math', () => {
    const html = render('Price is \\$100 and \\$200');
    expect(html).toContain('$100');
    expect(html).not.toContain('class="katex"');
  });
  test('HTML passthrough is disabled (html: false)', () => {
    const html = render('Lisa Smith Kilpela, Ph.D.<sup>a</sup>');
    expect(html).toContain('&lt;sup&gt;');
    expect(html).not.toContain('<sup>a</sup>');
  });
  test('safely parses semantic <kbd> tags while keeping other HTML escaped', () => {
    const html = render('Use <kbd>Alt</kbd>+<kbd>M</kbd> or <script>alert(1)</script>');
    expect(html).toContain('<kbd>Alt</kbd>+<kbd>M</kbd>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });
  test('standard GFM tables still render', () => {
    expect(render('| a | b |\n|---|---|\n| 1 | 2 |\n')).toContain('<table>');
  });
});

describe('body content preserved verbatim (Gotcha #7)', () => {
  test('body content preserved verbatim (GFM passthrough)', () => {
    const body = '# Title\n\nParagraph with **bold**, *italic*, and `code`.\n\n- one\n- two\n';
    const r = parseFrontmatter(`---\ntitle: T\n---\n\n${body}`, process.cwd());
    expect(r.body.trim()).toBe(body.trim());
  });
});

describe('callout alert line breaks', () => {
  test('consecutive "> ..." lines in a bare "[!]" alert wrap naturally without <br>', () => {
    const html = render('> [!]\n> Free as in **Freedom**.\n> Free as **free beer**.\n');
    expect(html).toContain('class="alert"');
    expect(html).not.toContain('<br>');
    expect(html).toContain('Free as in <strong>Freedom</strong>.\nFree as <strong>free beer</strong>.');
  });

  test('titled alert merges soft-wrapped lines without <br>', () => {
    const html = render('> [!NOTE]\n> First line.\n> Second line.\n');
    expect(html).toContain('alert-label');
    expect(html).not.toContain('<br>');
    expect(html).toContain('First line.\nSecond line.');
  });

  test('explicit hardbreaks inside alerts still emit <br>', () => {
    const html = render('> [!WARNING]\n> **Bold** and `code`.\\\n> *Italic* too.\n');
    expect(html).toContain('<strong>Bold</strong> and <code>code</code>.<br>\n<em>Italic</em> too.');
  });

  test('blank-line-separated alert lines stay separate paragraphs without <br>', () => {
    const html = render('> [!]\n> First.\n>\n> Second.\n');
    expect(html.match(/<br>/g) || []).toHaveLength(0);
    expect(html).toContain('<p>First.</p>\n<p>Second.</p>');
  });

  test('plain blockquotes (non-alert) are not affected', () => {
    const html = render('> Walk the line.\n> Walk it twice.\n');
    expect(html).not.toContain('<br>');
    expect(html).toContain('<blockquote>');
  });
});
