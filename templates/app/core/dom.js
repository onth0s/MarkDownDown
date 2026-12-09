// ── Core DOM References, Popovers, Storage & Clipboard ──────────────────────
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

export const store = {
  get(key, fallback) {
    try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
  },
  set(key, val) {
    try { localStorage.setItem(key, val); } catch (_) {}
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  },
};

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
