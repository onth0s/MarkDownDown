import { extractProse, extractFences, decodeEntities } from '../src/renderer/html-extract.js';

describe('html-extract contract', () => {
  test('extractProse returns empty array when no <article> exists', () => {
    expect(extractProse('<div>hello</div>')).toEqual([]);
  });

  test('strips nested same-name tags inside skipped chrome classes', () => {
    const html = `<article>
      <div class="code-actions"><div class="inner"><span>Copy</span></div></div>
      <p>Visible prose</p>
    </article>`;
    const runs = extractProse(html);
    expect(runs.join('').trim()).toBe('Visible prose');
  });

  test('strips nested <span class="katex"> trees without leaking math text', () => {
    const html = `<article><p>Before <span class="katex"><span class="katex-html"><span class="base">x+1</span></span></span> after</p></article>`;
    const runs = extractProse(html);
    expect(runs).toEqual(['Before ', ' after']);
  });

  test('strips SVG-in-HTML and <pre> blocks', () => {
    const html = `<article>
      <p>Intro</p>
      <svg viewBox="0 0 10 10"><g><text>DiagramNode</text></g></svg>
      <pre><code>&lt;div&gt;escaped&lt;/div&gt;</code></pre>
      <p>Outro</p>
    </article>`;
    const runs = extractProse(html);
    expect(runs.join(' ').replace(/\s+/g, ' ').trim()).toBe('Intro Outro');
  });

  test('re-merges <wbr> splits and drops whitespace-only runs immediately after <br>', () => {
    const html = `<article><p>word/<wbr>word</p><p>line1<br>\n  line2</p></article>`;
    const runs = extractProse(html);
    expect(runs).toContain('word/word');
    expect(runs.some((r) => r === '\n  ')).toBe(false);
    expect(runs.some((r) => r.includes('line2'))).toBe(true);
  });

  test('preserves unicode and emoji prose runs', () => {
    const html = `<article><p>Hello 🚀 日本語 café</p></article>`;
    expect(extractProse(html)).toEqual(['Hello 🚀 日本語 café']);
  });

  test('extractFences decodes data-raw payloads in document order', () => {
    const html = `<article>
      <div class="code-wrap diagram" data-raw="A --&gt; B"></div>
      <div class="code-wrap table" data-raw="| a | b |&#10;|---|---|"></div>
    </article>`;
    expect(extractFences(html)).toEqual(['A --> B', '| a | b |\n|---|---|']);
  });

  test('decodeEntities decodes standard HTML entities', () => {
    expect(decodeEntities('&lt;a&gt; &amp; &quot;b&quot; &#39;c&#39;')).toBe('<a> & "b" \'c\'');
  });
});
