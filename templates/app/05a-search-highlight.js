import { article } from './01-core.js';

// ── Diagram, Table & DOM Search Highlighting ───────────────────────────────
const diagramContainers = article ? [...article.querySelectorAll('.code-wrap.diagram')] : [];
const tableContainers = article ? [...article.querySelectorAll('.code-wrap.table')] : [];

const origTextNodes = new WeakMap();
const labelCache = new WeakMap();

/** @param {Element} container */
export function getContainerLabels(container) {
  const anyContainer = /** @type {Element & { __diagramModel?: { labels?: Array<{ text: string; offset: number; ord: number }> } }} */ (container);
  if (anyContainer.__diagramModel?.labels) return anyContainer.__diagramModel.labels;
  if (labelCache.has(container)) return labelCache.get(container);
  let labels = null;
  if (container instanceof HTMLElement && container.dataset.labels) {
    try { labels = JSON.parse(container.dataset.labels); } catch (_) {}
  }
  labelCache.set(container, labels);
  return labels;
}

/** @param {Node} el @param {Node} root */
export function sourceOffsetOf(el, root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let off = 0;
  let n;
  while ((n = walker.nextNode())) {
    if (el.contains(n)) {
      return off + Math.max(0, (n.nodeValue || '').indexOf(el.textContent || ''));
    }
    off += (n.nodeValue || '').length;
  }
  return -1;
}

/** @param {boolean} caseSensitive */
export function syncDiagramHighlights(caseSensitive) {
  for (const container of [...diagramContainers, ...tableContainers]) {
    const svgs = [...container.querySelectorAll('.diagram-render svg, .table-render svg')];
    if (!svgs.length) continue;
    const labels = getContainerLabels(container);
    const codeEl = container.querySelector('code');
    const marks = [...container.querySelectorAll('mark[data-search-match="true"]')];

    for (const svg of svgs) {
      const byOrd = new Map();
      svg.querySelectorAll('[data-label-ord]').forEach(g => {
        const ord = Number(g.getAttribute('data-label-ord'));
        if (ord >= 0) byOrd.set(ord, g);
        g.classList.remove('is-hit', 'is-current');
        g.querySelectorAll('text').forEach(t => {
          const saved = origTextNodes.get(t);
          if (saved) {
            t.replaceChildren(...saved.map(n => n.cloneNode(true)));
            origTextNodes.delete(t);
          }
        });
      });

      for (const mark of marks) {
        const off = codeEl ? sourceOffsetOf(mark, codeEl) : -1;
        let matchedG = null;

        if (labels && off >= 0) {
          const label = labels.find(l => off >= l.offset && off < l.offset + l.text.length);
          if (label) matchedG = byOrd.get(label.ord);
        }

        const markText = (mark.textContent || '').trim();
        if (!matchedG && markText.length >= 2) {
          const lowerMark = markText.toLowerCase();
          for (const g of byOrd.values()) {
            const nodeText = (g.textContent || '').toLowerCase();
            if (nodeText.includes(lowerMark)) {
              matchedG = g;
              break;
            }
          }
        }

        if (matchedG) {
          matchedG.classList.add('is-hit');
          const isCurrent = mark.classList.contains('search-current');
          if (isCurrent) matchedG.classList.add('is-current');

          if (markText.length >= 1) {
            const needle = caseSensitive ? markText : markText.toLowerCase();
            matchedG.querySelectorAll('text').forEach(t => {
              if (!origTextNodes.has(t)) {
                origTextNodes.set(t, [...t.childNodes].map(n => n.cloneNode(true)));
              }
              const plain = t.textContent || '';
              const haystack = caseSensitive ? plain : plain.toLowerCase();
              const idx = haystack.indexOf(needle);
              if (idx >= 0) {
                if (!t.firstElementChild) {
                  const before = plain.slice(0, idx);
                  const hit = plain.slice(idx, idx + needle.length);
                  const after = plain.slice(idx + needle.length);
                  const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
                  span.setAttribute('class', isCurrent ? 'svg-mark is-current' : 'svg-mark is-hit');
                  span.textContent = hit;
                  t.replaceChildren();
                  if (before) t.appendChild(document.createTextNode(before));
                  t.appendChild(span);
                  if (after) t.appendChild(document.createTextNode(after));
                } else {
                  const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
                  let currNode;
                  while ((currNode = walker.nextNode())) {
                    const cText = currNode.nodeValue || '';
                    const cHaystack = caseSensitive ? cText : cText.toLowerCase();
                    const cIdx = cHaystack.indexOf(needle);
                    if (cIdx >= 0) {
                      const before = cText.slice(0, cIdx);
                      const hit = cText.slice(cIdx, cIdx + needle.length);
                      const after = cText.slice(cIdx + needle.length);
                      const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
                      span.setAttribute('class', isCurrent ? 'svg-mark is-current' : 'svg-mark is-hit');
                      span.textContent = hit;
                      const frag = document.createDocumentFragment();
                      if (before) frag.appendChild(document.createTextNode(before));
                      frag.appendChild(span);
                      if (after) frag.appendChild(document.createTextNode(after));
                      currNode.parentNode.replaceChild(frag, currNode);
                      break;
                    }
                  }
                }
              }
            });
          }
        }
      }
    }
  }
}

export function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** @param {Element[]} searchableNodes */
export function restoreSearchDOM(searchableNodes) {
  searchableNodes.forEach(node => {
    const marks = node.querySelectorAll('mark[data-search-match]');
    if (marks.length) {
      marks.forEach(mark => {
        const parent = mark.parentNode;
        if (parent) parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
      });
      node.normalize();
    }
    if (node instanceof HTMLElement) node.hidden = false;
  });
}

/** @param {Node} node @param {string} query @param {boolean} caseSensitive */
export function highlightNode(node, query, caseSensitive) {
  const re = new RegExp(escapeRegex(query), caseSensitive ? 'g' : 'gi');
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  let textNode;
  while ((textNode = walker.nextNode())) {
    if (textNode.parentElement?.closest('svg, .heading-anchor, .katex-mathml, script, style')) continue;
    if (textNode.parentElement?.closest('code.language-mirror')) continue;
    textNodes.push(textNode);
  }
  let cnt = 0;
  for (const text of textNodes) {
    const val = text.nodeValue || '';
    re.lastIndex = 0;
    if (!re.test(val)) continue;
    re.lastIndex = 0;
    const fragment = document.createDocumentFragment();
    let last = 0;
    let match;
    while ((match = re.exec(val)) !== null) {
      fragment.appendChild(document.createTextNode(val.slice(last, match.index)));
      const mark = document.createElement('mark');
      mark.dataset.searchMatch = 'true';
      mark.textContent = match[0];
      fragment.appendChild(mark);
      cnt++;
      last = match.index + match[0].length;
    }
    fragment.appendChild(document.createTextNode(val.slice(last)));
    /** @type {Text} */ (text).replaceWith(fragment);
  }
  return cnt;
}
