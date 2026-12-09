import { createMarkdownParser } from '../src/parser/markdown.js';
import { createRenderContext } from '../src/parser/render-context.js';
import { buildGraphicChrome } from '../src/renderer/blocks/chrome.js';

describe('document render mode & buildGraphicChrome', () => {
  const md = createMarkdownParser();

  test('wraps plain pre/code block with .code-wrap and copy button', () => {
    const output = md.render('```js\nconsole.log("hi");\n```', createRenderContext({ mode: 'document' }));
    expect(output).toContain('<div class="code-wrap">');
    expect(output).toContain('<button class="copy-btn"');
    expect(output).toContain('language-js');
  });

  test('adds copy button and download actions to diagram/table wrapper', () => {
    const output = md.render('```diagram\nTITLE: My Diagram\nA --> B\n```', createRenderContext({ mode: 'document' }));
    expect(output).toContain('class="code-title-bar"');
    expect(output).toContain('My Diagram');
    expect(output).toContain('class="download-btn"');
    expect(output).toContain('class="view-toggle-btn"');
    expect(output).toContain('>Raw</span>');
  });

  test('does not add copy button to .code-wrap.mirror blocks', () => {
    const output = md.render('```mirror qa\nQ: What is this?\nA: A test.\n```', createRenderContext({ mode: 'document' }));
    expect(output).toContain('class="code-wrap mirror"');
    expect(output).not.toContain('class="copy-btn"');
  });

  test('buildGraphicChrome emits title bar when title is provided and inline copy button otherwise', () => {
    const withTitle = buildGraphicChrome('Chart', true);
    expect(withTitle).toContain('class="code-title-bar"');
    expect(withTitle).toContain('class="copy-btn in-title-bar"');
    expect(withTitle).toContain('class="view-toggle-btn"');

    const withoutTitle = buildGraphicChrome('', false);
    expect(withoutTitle).not.toContain('class="code-title-bar"');
    expect(withoutTitle).toContain('class="copy-btn"');
    expect(withoutTitle).not.toContain('class="view-toggle-btn"');
  });
});
