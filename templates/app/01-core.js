import { hexToRgb, darkenHex, getContrastFg, hexToHsl, hslToHex } from '../../src/util/color.ts';

// ── Core DOM, Navigation Stack & State ──────────────────────────────────────
export const root = document.documentElement;
export const body = document.body;
export const article = document.getElementById('article');
export const toc = document.getElementById('toc');
export const sidebar = document.getElementById('sidebar');
export const search = /** @type {HTMLInputElement | null} */ (document.getElementById('search'));
export const count = document.getElementById('searchCount');
export const noResults = document.getElementById('noResults');
export const settings = document.getElementById('settings');
export const progress = document.getElementById('progress');
export const backtop = document.getElementById('backtop');

export const headings = article ? [...article.querySelectorAll('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id], .alert[id]')].filter(h => !h.closest('.hero')) : [];
export const hasHero = article ? !!article.querySelector('.hero') : false;
export const mirrorBlocks = article ? [...article.querySelectorAll('.mirror-block')] : [];

export const navHistoryBar = document.getElementById('navHistoryBar');
export const navClearBtn = document.getElementById('navClearBtn');
export const navBackBtn = document.getElementById('navBackBtn');
export const navBackLabel = document.getElementById('navBackLabel');
export const navForwardBtn = document.getElementById('navForwardBtn');
export const navForwardLabel = document.getElementById('navForwardLabel');

export const hooks = {
  detectActiveHeading: () => null,
  setActive: (_id) => {},
  setTocScrollActive: (_v) => {},
  rebuildSearch: (_q) => {},
  updateClearButton: () => {},
  adjustArticleBottomPadding: () => {},
};

const MDD_ROUTES = __ROUTES__;

// Trusted DOM markup helpers (restricted to internal SVG icon templates)
export function setTrustedSvg(el, svgMarkup) {
  el.innerHTML = svgMarkup;
}

export function safeDecode(s) {
  try { return decodeURIComponent(s); } catch (_) { return s; }
}

export function prefersReducedMotion() {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function scrollBehavior() {
  return prefersReducedMotion() ? 'auto' : 'smooth';
}

export function setNavOpen(open) {
  body.classList.toggle('nav-open', Boolean(open));
  const btn = document.getElementById('navBtn');
  if (btn) btn.setAttribute('aria-expanded', String(Boolean(open)));
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function closeAllPopovers() {
  const dropdownMenu = document.getElementById('dropdownMenu');
  const menuBtn = document.getElementById('menuBtn');
  if (dropdownMenu) dropdownMenu.classList.remove('open');
  if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');

  if (settings) settings.classList.remove('open');
  const settingsBtn = document.getElementById('settingsBtn');
  if (settingsBtn) settingsBtn.setAttribute('aria-expanded', 'false');

  const docStats = document.getElementById('docStats');
  if (docStats && !docStats.hidden) {
    docStats.hidden = true;
    docStats.classList.remove('open');
    const docStatsBtn = document.getElementById('docStatsBtn');
    if (docStatsBtn) docStatsBtn.setAttribute('aria-expanded', 'false');
  }
}

// ── Bidirectional Navigation Stack ──────────────────────────────────────────
export const backStack = [];
export const forwardStack = [];
let initialScrollDone = false;
export function isInitialScrollDone() { return initialScrollDone; }
export function setInitialScrollDone(v) { initialScrollDone = !!v; }

export function getSectionLabel(id) {
  if (!id) return '';
  if (MDD_ROUTES && MDD_ROUTES[id]) return MDD_ROUTES[id];
  const el = document.getElementById(id);
  if (el) {
    const text = [...el.childNodes]
      .filter(n => !(n instanceof Element && n.classList.contains('heading-anchor')))
      .map(n => n.textContent)
      .join('')
      .trim();
    if (text) return text.length > 40 ? text.slice(0, 37) + '…' : text;
  }
  return id;
}

export function updateNavHistoryUI() {
  if (!navHistoryBar) return;
  const hasBack = backStack.length > 0;
  const hasForward = forwardStack.length > 0;

  if (!hasBack && !hasForward) {
    navHistoryBar.hidden = true;
    return;
  }

  navHistoryBar.hidden = false;

  if (hasBack) {
    navBackBtn.hidden = false;
    const topBack = backStack[backStack.length - 1];
    navBackLabel.textContent = topBack.label || 'Back';
  } else {
    navBackBtn.hidden = true;
  }

  if (hasForward) {
    navForwardBtn.hidden = false;
    const topFwd = forwardStack[forwardStack.length - 1];
    navForwardLabel.textContent = topFwd.label || 'Forward';
  } else {
    navForwardBtn.hidden = true;
  }

  // Position strictly to the right outside of the sidebar
  if (sidebar && window.innerWidth > 900) {
    if (body.classList.contains('sidebar-right')) {
      navHistoryBar.style.left = 'calc(max(0px, (100vw - 1500px) / 2) + 20px)';
    } else if (body.classList.contains('sidebar-collapsed') && !body.classList.contains('nav-open')) {
      navHistoryBar.style.left = 'max(20px, env(safe-area-inset-left))';
    } else {
      const rect = sidebar.getBoundingClientRect();
      navHistoryBar.style.left = `${Math.round(rect.right + 20)}px`;
    }
  } else {
    navHistoryBar.style.left = 'max(16px, env(safe-area-inset-left))';
  }
}

export function highlightJumpTarget(target) {
  if (!target) return;
  let el = null;
  if (typeof target === 'string') {
    el = target === '__doc-title__' ? (article?.querySelector('.hero h1') || article?.querySelector('.hero')) : document.getElementById(target);
  } else if (target instanceof Element) {
    el = target;
  }
  if (el instanceof HTMLElement) {
    el.classList.remove('is-jump-returned');
    void el.offsetWidth; // trigger reflow
    el.classList.add('is-jump-returned');
    setTimeout(() => el.classList.remove('is-jump-returned'), 1300);
  }
}

export function navigateHistoryBack() {
  if (!backStack.length) return;
  const currentActive = hooks.detectActiveHeading() || (hasHero ? '__doc-title__' : (headings[0]?.id ?? ''));
  const currentSearch = search ? search.value.trim() : '';

  const prev = backStack.pop();

  const currentEntry = {
    y: window.scrollY,
    id: currentActive,
    label: getSectionLabel(currentActive) || 'Forward',
    linkEl: prev.linkEl,
    searchQuery: currentSearch || undefined
  };
  forwardStack.push(currentEntry);

  updateNavHistoryUI();

  if (prev.searchQuery !== undefined) {
    if (search) {
      search.value = prev.searchQuery;
      hooks.rebuildSearch(prev.searchQuery);
      hooks.updateClearButton();
    }
  } else if (search && search.value) {
    search.value = '';
    hooks.rebuildSearch('');
    hooks.updateClearButton();
  }

  hooks.setTocScrollActive(true);
  const targetY = prev.y;
  if (prev.id) {
    hooks.setActive(prev.id);
  }

  window.scrollTo(0, targetY);
  highlightJumpTarget(prev.linkEl || prev.id);
  hooks.setTocScrollActive(false);
  if (prev.id) hooks.setActive(prev.id);
}

export function navigateHistoryForward() {
  if (!forwardStack.length) return;
  const currentActive = hooks.detectActiveHeading() || (hasHero ? '__doc-title__' : (headings[0]?.id ?? ''));
  const currentSearch = search ? search.value.trim() : '';

  const next = forwardStack.pop();

  const currentEntry = {
    y: window.scrollY,
    id: currentActive,
    label: (next.linkEl ? (next.linkEl.textContent.trim() || getSectionLabel(currentActive)) : getSectionLabel(currentActive)) || 'Back',
    linkEl: next.linkEl,
    searchQuery: currentSearch || undefined
  };
  backStack.push(currentEntry);

  updateNavHistoryUI();

  if (next.searchQuery !== undefined) {
    if (search) {
      search.value = next.searchQuery;
      hooks.rebuildSearch(next.searchQuery);
      hooks.updateClearButton();
    }
  } else if (search && search.value) {
    search.value = '';
    hooks.rebuildSearch('');
    hooks.updateClearButton();
  }

  hooks.setTocScrollActive(true);
  const targetY = next.y;
  if (next.id) {
    hooks.setActive(next.id);
  }

  window.scrollTo(0, targetY);
  highlightJumpTarget(next.id);
  hooks.setTocScrollActive(false);
  if (next.id) hooks.setActive(next.id);
}

export const store = {
  get(key, fallback) {
    try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch (_) {}
  }
};

export function onScrollEnd(callback) {
  let done = false;
  let timer;
  let handler = null;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(fallbackTimer);
    clearTimeout(timer);
    document.removeEventListener('scrollend', finish);
    if (handler) document.removeEventListener('scroll', handler);
    callback();
  };
  const fallbackTimer = setTimeout(finish, 700);
  if ('onscrollend' in window) {
    document.addEventListener('scrollend', finish, { once: true });
  } else {
    handler = () => {
      clearTimeout(timer);
      timer = setTimeout(finish, 100);
    };
    document.addEventListener('scroll', handler, { passive: true });
    handler();
  }
}

// Lightness window in which a colour keeps its own tone. Outside it a colour is
// an extreme -- a white knockout, a black shadow -- whose only job is to
// contrast with the shapes it sits on.
var LOGO_MID_LO = 15;
var LOGO_MID_HI = 85;
var LOGO_KNOCKOUT_L = 97;
var LOGO_SHADOW_L = 3;

// Mirrored verbatim from src/renderer/logo.ts (resolveLogoLightness). A
// mid-tone shape keeps its relative lightness; an extreme would then land on
// the accent's own lightness and collapse onto that shape, so on multi-tone
// artwork it is pushed to the far end instead. Single-tone logos still snap
// wholesale to the accent.
//
// `tones` is every lightness the compile step emitted for this logo. It is a
// fixed point: having emitted {66, 97}, re-reading {66, 97} yields {66, 97},
// so recolouring at runtime cannot undo the compile-time decision.
function resolveLogoLightness(l, targetL, tones) {
  if (typeof l !== 'number' || isNaN(l)) return targetL;
  if (l > LOGO_MID_LO && l < LOGO_MID_HI) return l;
  if (new Set(tones).size <= 1) return targetL;
  return l >= LOGO_MID_HI ? LOGO_KNOCKOUT_L : LOGO_SHADOW_L;
}

const docAccent = __ACCENT__;
const docTheme = __THEME__;
const faviconTmpl = __FAVICON__;

export function setAccent(hex, isInitial = false) {
  if (typeof hex !== 'string') return;
  let cleanHex = hex.trim();
  if (!cleanHex.startsWith('#')) cleanHex = '#' + cleanHex;
  let n = cleanHex.slice(1);
  if (n.length === 3) cleanHex = '#' + n.split('').map(c => c + c).join('');
  if (!/^#[0-9a-f]{6}$/i.test(cleanHex)) return;
  hex = cleanHex.toLowerCase();
  root.style.setProperty('--accent', hex);
  root.style.setProperty('--accent-rgb', hexToRgb(hex));
  const fg = getContrastFg(hex);
  root.style.setProperty('--accent-fg', fg);
  root.style.setProperty('--accent-tint-dark', `color-mix(in srgb, __BASE_DARK_BG__ __DARK_BG_MIX__, ${hex} __DARK_BG_TINT__)`);
  root.style.setProperty('--accent-surface-dark', `color-mix(in srgb, __BASE_DARK_SURFACE__ __DARK_SURF_MIX__, ${hex} __DARK_SURF_TINT__)`);
  root.style.setProperty('--accent-tint-light', `color-mix(in srgb, __BASE_LIGHT_BG__ __LIGHT_BG_MIX__, ${hex} __LIGHT_BG_TINT__)`);
  root.style.setProperty('--accent-surface-light', `color-mix(in srgb, __BASE_LIGHT_SURFACE__ __LIGHT_SURF_MIX__, ${hex} __LIGHT_SURF_TINT__)`);

  const dark = darkenHex(hex);
  const [targetH, targetS, targetL] = hexToHsl(hex);
  
  const favicon = /** @type {HTMLLinkElement | null} */ (document.getElementById('dynamicFavicon'));
  // Update dynamic favicon only if not initial matching static HTML, or when actively changed
  if (favicon) {
    if (faviconTmpl.startsWith('data:')) {
      if (favicon.getAttribute('href') !== faviconTmpl) {
        favicon.href = faviconTmpl;
      }
    } else if (!isInitial || hex.toLowerCase() !== docAccent.toLowerCase()) {
      // The whole template's tone set has to be known before any single colour
      // is resolved, or the first extreme we hit decides multi-tone-ness alone.
      const faviconTones = [...faviconTmpl.matchAll(/\{L_(\d+)\}/g)]
        .map(m => parseInt(m[1], 10))
        .filter(n => !isNaN(n));
      const svg = faviconTmpl
        .replace(/\{accent\}/g, hex)
        .replace(/\{accentDark\}/g, dark)
        .replace(/\{accentFg\}/g, fg)
        .replace(/\{L_(\d+)\}/g, (_, lStr) => {
          return hslToHex(targetH, targetS, resolveLogoLightness(parseInt(lStr, 10), targetL, faviconTones));
        });
      const newHref = 'data:image/svg+xml,' + encodeURIComponent(svg);
      if (favicon.getAttribute('href') !== newHref) {
        favicon.href = newHref;
      }
    }
  }

  // Dynamically recolor navbar SVG elements only if accent diverges from pre-compiled static HTML
  if (!isInitial || hex.toLowerCase() !== docAccent.toLowerCase()) {
    const navBrandLogo = document.querySelector('.brand svg.brand-logo');
    if (navBrandLogo) {
      const brandEls = [...navBrandLogo.querySelectorAll('[data-l]')];
      const brandTones = brandEls
        .map(el => parseInt(el.getAttribute('data-l'), 10))
        .filter(n => !isNaN(n));
      brandEls.forEach(el => {
        const mappedHex = hslToHex(
          targetH,
          targetS,
          resolveLogoLightness(parseInt(el.getAttribute('data-l'), 10), targetL, brandTones),
        );
        if (el.hasAttribute('fill') && el.getAttribute('fill') !== 'none') {
          el.setAttribute('fill', mappedHex);
        }
        if (el.hasAttribute('stroke') && el.getAttribute('stroke') !== 'none') {
          el.setAttribute('stroke', mappedHex);
        }
      });
    }
  }

  // Dynamically recolor any embedded logo SVGs in the document to match active accent (both onLoad and onAccentChange)
  document.querySelectorAll('img').forEach(img => {
    const alt = img.getAttribute('alt') || '';
    const src = img.getAttribute('src') || '';
    if (img.dataset.recolor === 'accent' || src.includes('mdpp-logo') || alt.includes('mdpp-logo')) {
      if (!img.dataset.origSvg) {
        if (src.startsWith('data:image/svg+xml;base64,')) {
          try {
            const bin = atob(src.slice(26));
            const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
            img.dataset.origSvg = new TextDecoder().decode(bytes);
          } catch (_) {}
        } else if (src.startsWith('data:image/svg+xml,')) {
          img.dataset.origSvg = safeDecode(src.slice(19));
        }
      }
      if (img.dataset.origSvg) {
        const recolored = img.dataset.origSvg.replace(/fill=["']#[0-9a-fA-F]{3,8}["']/gi, m => {
          if (m.toLowerCase().includes('#fff')) return m;
          return `fill="${hex}"`;
        });
        img.src = 'data:image/svg+xml,' + encodeURIComponent(recolored);
      }
    }
  });

  if (!isInitial) {
    store.set('mdd-accent', hex);
  }
  const picker = /** @type {HTMLInputElement | null} */ (document.getElementById('colorPicker'));
  if (picker) picker.value = hex;
  document.querySelectorAll('.swatch').forEach(s => {
    if (!(s instanceof HTMLElement)) return;
    const isMatch = (s.dataset.color || '').toLowerCase() === hex.toLowerCase();
    s.classList.toggle('active', isMatch);
    s.setAttribute('aria-pressed', String(isMatch));
  });
}

export function setTheme(theme, isInitial = false) {
  root.dataset.theme = theme === 'light' ? 'light' : 'dark';
  const themeBtn = document.getElementById('themeBtn');
  if (themeBtn) themeBtn.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
  if (!isInitial) {
    store.set('mdd-theme', root.dataset.theme);
  }
}

export function setMode(mode, isInitial = false) {
  const validMode = mode === 'mirror' ? 'mirror' : 'read';
  body.dataset.mode = validMode;
  root.dataset.mode = validMode;
  const readBtn = document.getElementById('modeReadBtn');
  const mirrorBtn = document.getElementById('modeMirrorBtn');
  if (readBtn && mirrorBtn) {
    const isRead = validMode === 'read';
    readBtn.classList.toggle('active', isRead);
    readBtn.setAttribute('aria-checked', String(isRead));
    readBtn.setAttribute('tabindex', isRead ? '0' : '-1');
    mirrorBtn.classList.toggle('active', !isRead);
    mirrorBtn.setAttribute('aria-checked', String(!isRead));
    mirrorBtn.setAttribute('tabindex', isRead ? '-1' : '0');
  }
  if (validMode === 'read') {
    document.querySelectorAll('.mirror-block.is-peek-open').forEach(b => b.classList.remove('is-peek-open'));
  }
  if (!isInitial) {
    store.set(`mdd_mode_${location.pathname}`, validMode);
    hooks.adjustArticleBottomPadding();
  }
}

const modeSwitch = document.getElementById('modeSwitch');
const mirrorGlobalCount = document.getElementById('mirrorGlobalCount');
if (mirrorBlocks.length > 0) {
  if (mirrorGlobalCount) {
    mirrorGlobalCount.textContent = String(mirrorBlocks.length);
    mirrorGlobalCount.hidden = false;
  }
} else {
  if (modeSwitch) modeSwitch.style.display = 'none';
  const mirrorSettingRow = /** @type {HTMLElement | null} */ (document.querySelector('.mirror-setting-row'));
  if (mirrorSettingRow) mirrorSettingRow.style.display = 'none';
}

// Initialize on page load without causing flash
const initialAccent = store.get('mdd-accent', docAccent);
const initialTheme = store.get('mdd-theme', docTheme);
const initialMode = store.get(`mdd_mode_${location.pathname}`, 'read');
setAccent(initialAccent, true);
setTheme(initialTheme, true);
setMode(initialMode, true);

// ── Shared Clipboard Helper ────────────────────────────────────────────────
export async function copyToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch (_) {
    return false;
  }
}
