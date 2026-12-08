import { root, body, article, copyToClipboard, setTrustedSvg, downloadBlob } from './01-core.js';

// ── Copy, View Toggle & SVG/JPG Download (event delegation on article) ───────
const ICON_RAW_CODE = '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>';
const ICON_RENDERED_DIAG = '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>';

const copyBtnTimers = new WeakMap();

(article || document).addEventListener('click', async (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;
  const copyBtn = /** @type {HTMLElement | null} */ (target.closest('.copy-btn'));
  if (copyBtn) {
    const parent = copyBtn.closest('.code-wrap') || copyBtn.parentElement;
    if (!parent) return;
    let code = parent.getAttribute('data-raw');
    if (!code) {
      code = parent.querySelector('code')?.textContent ?? '';
    }
    if (!copyBtn.dataset.origLabel) {
      copyBtn.dataset.origLabel = copyBtn.textContent || 'Copy';
    }
    const orig = copyBtn.dataset.origLabel;
    clearTimeout(copyBtnTimers.get(copyBtn));
    const ok = await copyToClipboard(code);
    copyBtn.textContent = ok ? 'Copied' : 'Copy failed';
    copyBtnTimers.set(copyBtn, setTimeout(() => { copyBtn.textContent = orig; }, 1000));
    return;
  }

  const toggleBtn = target.closest('.view-toggle-btn');
  if (toggleBtn) {
    const wrap = toggleBtn.closest('.code-wrap');
    if (!wrap) return;
    const isRaw = wrap.classList.toggle('show-raw');
    const textSpan = toggleBtn.querySelector('.view-toggle-text');
    const iconSvg = toggleBtn.querySelector('.view-toggle-icon');
    if (textSpan) {
      textSpan.textContent = isRaw ? 'Rendered' : 'Raw';
    }
    if (iconSvg) {
      setTrustedSvg(iconSvg, isRaw ? ICON_RENDERED_DIAG : ICON_RAW_CODE);
    }
    toggleBtn.setAttribute('aria-label', isRaw ? 'Show rendered view' : 'Show raw DSL');
    toggleBtn.setAttribute('title', isRaw ? 'Show rendered view' : 'Show raw DSL');
    return;
  }

  const btn = /** @type {HTMLElement | null} */ (target.closest('.download-btn'));
  if (btn) {
    const wrap = btn.closest('.code-wrap');
    if (!wrap) return;
    const format = btn.dataset.format || 'svg';
    const isDiagram = wrap.classList.contains('diagram');
    const isTable = wrap.classList.contains('table');
    let svg = null;

    if (isDiagram) {
      const render = wrap.querySelector('.diagram-render');
      if (render) {
        const visibleSvg = [...render.querySelectorAll('svg')].find(s => {
          const style = window.getComputedStyle(s.parentElement || s);
          return style.display !== 'none';
        });
        svg = visibleSvg || render.querySelector('svg');
      }
    } else if (isTable) {
      svg = wrap.querySelector('.table-render svg');
    }

    // Fallback: If table is GFM HTML table, render it onto canvas directly for JPG
    let isGfmTableFallback = false;
    if (!svg && isTable && wrap.querySelector('table')) {
      const tbl = wrap.querySelector('table');
      if (tbl) {
        isGfmTableFallback = true;
        const tblRect = tbl.getBoundingClientRect();
        const w = Math.max(300, Math.ceil(tblRect.width || tbl.scrollWidth || 600));
        const h = Math.max(100, Math.ceil(tblRect.height || tbl.scrollHeight || 400));
        const currentTheme = root.dataset.theme || 'dark';
        const isDark = currentTheme !== 'light';
        const bg = isDark ? '#0f172a' : '#ffffff';
        const fg = isDark ? '#f8fafc' : '#0f172a';
        const accent = getComputedStyle(root).getPropertyValue('--accent').trim() || '#3b82f6';
        const border = isDark ? '#334155' : '#e2e8f0';
        const surf2 = isDark ? '#1e293b' : '#f1f5f9';

        const SVG_NS = 'http://www.w3.org/2000/svg';
        const svgWrapper = document.createElementNS(SVG_NS, 'svg');
        svgWrapper.setAttribute('xmlns', SVG_NS);
        svgWrapper.setAttribute('width', String(w));
        svgWrapper.setAttribute('height', String(h));
        svgWrapper.setAttribute('viewBox', `0 0 ${w} ${h}`);

        const styleEl = document.createElementNS(SVG_NS, 'style');
        styleEl.textContent =
          `table { width:100%; border-collapse:collapse; background:${bg}; color:${fg}; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; font-size:13px; }` +
          `th,td { border:1px solid ${border}; padding:8px 12px; text-align:left; vertical-align:top; }` +
          `th { background:${surf2}; color:${accent}; font-weight:700; }`;

        const bgRect = document.createElementNS(SVG_NS, 'rect');
        bgRect.setAttribute('width', '100%');
        bgRect.setAttribute('height', '100%');
        bgRect.setAttribute('fill', bg);

        const fo = document.createElementNS(SVG_NS, 'foreignObject');
        fo.setAttribute('width', '100%');
        fo.setAttribute('height', '100%');
        fo.appendChild(tbl.cloneNode(true));

        svgWrapper.appendChild(styleEl);
        svgWrapper.appendChild(bgRect);
        svgWrapper.appendChild(fo);

        svg = svgWrapper;
      }
    }

    if (!svg) return;

    const rawTitle = wrap.getAttribute('data-title') || (isDiagram ? 'diagram' : 'table');
    const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]+/g, '_').trim() || (isDiagram ? 'diagram' : 'table');
    const svgClone = /** @type {SVGElement} */ (svg.cloneNode(true));

    // Remove any runtime search hit highlights from downloaded graphics
    svgClone.querySelectorAll('.is-hit, .is-current').forEach(el => el.classList.remove('is-hit', 'is-current'));
    svgClone.querySelectorAll('tspan.svg-mark').forEach(tspan => {
      const parentNode = tspan.parentNode;
      if (parentNode instanceof SVGElement) parentNode.textContent = parentNode.dataset.origText || parentNode.textContent;
    });

    if (!svgClone.getAttribute('xmlns')) {
      svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    const liveWrap = wrap;
    const isLight = root.dataset.theme === 'light';

    const getResolvedColor = (el, prop, fallback) => {
      if (el) {
        const val = window.getComputedStyle(el)[prop];
        if (val && val !== 'none' && val !== 'transparent' && val !== 'rgba(0, 0, 0, 0)') {
          return val;
        }
      }
      return fallback;
    };

    const computedWrap = window.getComputedStyle(liveWrap);
    const computedBody = window.getComputedStyle(body);
    const rootStyles = getComputedStyle(root);

    const bg = (computedWrap.backgroundColor && computedWrap.backgroundColor !== 'rgba(0, 0, 0, 0)' && computedWrap.backgroundColor !== 'transparent')
      ? computedWrap.backgroundColor
      : (computedBody.backgroundColor || (isLight ? '#f4f7fb' : '#0b0f16'));

    const sampleNodeRect = svg.querySelector('.node-rect') || liveWrap.querySelector('.node-rect');
    const sampleNodeTitle = svg.querySelector('.node-title') || liveWrap.querySelector('.node-title');
    const sampleNodeSub = svg.querySelector('.node-sub') || liveWrap.querySelector('.node-sub');
    const sampleEdgePath = svg.querySelector('.edge-path') || liveWrap.querySelector('.edge-path');
    const sampleEdgeLabelBg = svg.querySelector('.edge-label-bg') || liveWrap.querySelector('.edge-label-bg');
    const sampleEdgeLabelText = svg.querySelector('.edge-label-text') || liveWrap.querySelector('.edge-label-text');
    const sampleTblHeadBg = svg.querySelector('.tbl-head-bg') || liveWrap.querySelector('.tbl-head-bg');
    const sampleTblHeadText = svg.querySelector('.tbl-head-text') || liveWrap.querySelector('.tbl-head-text');
    const sampleTblCellBg = svg.querySelector('.tbl-cell-bg') || liveWrap.querySelector('.tbl-cell-bg');
    const sampleTblCellText = svg.querySelector('.tbl-cell-text') || liveWrap.querySelector('.tbl-cell-text');
    const sampleTblGrid = svg.querySelector('.tbl-grid') || liveWrap.querySelector('.tbl-grid');
    const sampleSubgraphBody = svg.querySelector('.subgraph-body') || liveWrap.querySelector('.subgraph-body');
    const sampleSubgraphHdr = svg.querySelector('.subgraph-hdr') || liveWrap.querySelector('.subgraph-hdr');
    const sampleSubgraphTitle = svg.querySelector('.subgraph-title') || liveWrap.querySelector('.subgraph-title');

    const accent = getResolvedColor(sampleNodeTitle, 'fill', rootStyles.getPropertyValue('--accent').trim() || '#3b82f6');
    const nodeRectFill = getResolvedColor(sampleNodeRect, 'fill', isLight ? '#ffffff' : '#172033');
    const nodeRectStroke = getResolvedColor(sampleNodeRect, 'stroke', isLight ? '#cbd5e1' : '#334155');
    const nodeSubFill = getResolvedColor(sampleNodeSub, 'fill', isLight ? '#475569' : '#cbd5e1');
    const edgePathStroke = getResolvedColor(sampleEdgePath, 'stroke', accent);
    const edgeLabelBg = getResolvedColor(sampleEdgeLabelBg, 'fill', isLight ? '#ffffff' : '#111827');
    const edgeLabelText = getResolvedColor(sampleEdgeLabelText, 'fill', isLight ? '#0f172a' : '#f8fafc');
    const tblHeadBg = getResolvedColor(sampleTblHeadBg, 'fill', isLight ? 'rgba(59,130,246,0.08)' : 'rgba(59,130,246,0.12)');
    const tblHeadText = getResolvedColor(sampleTblHeadText, 'fill', accent);
    const tblCellBg = getResolvedColor(sampleTblCellBg, 'fill', isLight ? '#ffffff' : '#172033');
    const tblCellText = getResolvedColor(sampleTblCellText, 'fill', isLight ? '#0f172a' : '#f8fafc');
    const tblGridStroke = getResolvedColor(sampleTblGrid, 'stroke', nodeRectStroke);
    const subgraphBodyFill = getResolvedColor(sampleSubgraphBody, 'fill', isLight ? '#f8fafc' : '#111827');
    const subgraphBodyStroke = getResolvedColor(sampleSubgraphBody, 'stroke', isLight ? '#e2e8f0' : '#1e293b');
    const subgraphHdrFill = getResolvedColor(sampleSubgraphHdr, 'fill', isLight ? '#f1f5f9' : '#1a2234');
    const subgraphHdrStroke = getResolvedColor(sampleSubgraphHdr, 'stroke', isLight ? '#e2e8f0' : '#1e293b');
    const subgraphTitleFill = getResolvedColor(sampleSubgraphTitle, 'fill', isLight ? '#64748b' : '#94a3b8');

    if (!isGfmTableFallback) {
      svgClone.querySelectorAll('style').forEach(s => s.remove());
    }

    svgClone.querySelectorAll('marker path').forEach(p => {
      const isStrokedMarker = p.getAttribute('fill') === 'none' || p.closest('marker')?.id?.includes('back');
      if (isStrokedMarker) {
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', accent);
      } else {
        p.setAttribute('fill', accent);
        p.setAttribute('stroke', 'none');
      }
      p.removeAttribute('style');
    });

    const vbAttr = (svgClone.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number);
    let minX = 0, minY = 0, vbW = 800, vbH = 600;
    if (vbAttr.length === 4 && !vbAttr.some(isNaN)) {
      [minX, minY, vbW, vbH] = vbAttr;
    } else {
      vbW = parseFloat(svgClone.getAttribute('width')) || 800;
      vbH = parseFloat(svgClone.getAttribute('height')) || 600;
    }

    let defs = svgClone.querySelector('defs');
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', String(minX));
    bgRect.setAttribute('y', String(minY));
    bgRect.setAttribute('width', String(vbW));
    bgRect.setAttribute('height', String(vbH));
    bgRect.setAttribute('fill', bg);
    bgRect.setAttribute('fill-opacity', '1');
    if (defs) {
      defs.insertAdjacentElement('afterend', bgRect);
    } else {
      svgClone.insertBefore(bgRect, svgClone.firstChild);
    }

    svgClone.querySelectorAll('.node-rect').forEach(el => {
      el.setAttribute('fill', nodeRectFill);
      el.setAttribute('stroke', nodeRectStroke);
      el.setAttribute('stroke-width', '1');
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.node-title').forEach(el => {
      el.setAttribute('fill', accent);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.setAttribute('font-weight', '700');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.node-sub').forEach(el => {
      el.setAttribute('fill', nodeSubFill);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.edge-path').forEach(el => {
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke', edgePathStroke);
      el.setAttribute('stroke-width', '1.6');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.edge-label-bg').forEach(el => {
      el.setAttribute('fill', edgeLabelBg);
      el.setAttribute('stroke', nodeRectStroke);
      el.setAttribute('stroke-width', '0.8');
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.edge-label-text').forEach(el => {
      el.setAttribute('fill', edgeLabelText);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.setAttribute('font-size', '11px');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.tbl-head-bg').forEach(el => {
      el.setAttribute('fill', tblHeadBg);
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.tbl-cell-bg').forEach(el => {
      el.setAttribute('fill', tblCellBg);
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.tbl-head-text').forEach(el => {
      el.setAttribute('fill', tblHeadText);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.setAttribute('font-weight', '700');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.tbl-cell-text').forEach(el => {
      el.setAttribute('fill', tblCellText);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.tbl-grid').forEach(el => {
      el.setAttribute('stroke', tblGridStroke);
      el.setAttribute('stroke-width', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.subgraph-body').forEach(el => {
      el.setAttribute('fill', subgraphBodyFill);
      el.setAttribute('stroke', subgraphBodyStroke);
      el.setAttribute('stroke-width', '1');
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.subgraph-hdr').forEach(el => {
      el.setAttribute('fill', subgraphHdrFill);
      el.setAttribute('stroke', subgraphHdrStroke);
      el.setAttribute('stroke-width', '1');
      el.setAttribute('fill-opacity', '1');
      el.removeAttribute('style');
    });
    svgClone.querySelectorAll('.subgraph-title').forEach(el => {
      el.setAttribute('fill', subgraphTitleFill);
      el.setAttribute('fill-opacity', '1');
      el.setAttribute('font-family', 'Inter, sans-serif');
      el.setAttribute('font-size', '12px');
      el.setAttribute('font-weight', '600');
      el.removeAttribute('style');
    });

    const svgXml = new XMLSerializer().serializeToString(svgClone);

    if (format === 'svg') {
      downloadBlob(new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' }), `${cleanTitle}.svg`);
    } else if (format === 'jpg') {
      const blob = new Blob([svgXml], { type: 'image/svg+xml;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.onerror = () => URL.revokeObjectURL(blobUrl);
      img.onload = () => {
        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vbW * scale);
        canvas.height = Math.round(vbH * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(jpgBlob => {
            if (jpgBlob) {
              downloadBlob(jpgBlob, `${cleanTitle}.jpg`);
            }
          }, 'image/jpeg', 0.96);
        }
        URL.revokeObjectURL(blobUrl);
      };
      img.src = blobUrl;
    }
  }
});
