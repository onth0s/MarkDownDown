import {
  article, toc, body, search, headings, hasHero, mirrorBlocks,
  backStack, forwardStack, getSectionLabel, updateNavHistoryUI,
  onScrollEnd, copyToClipboard, hooks, prefersReducedMotion,
} from './01-core.js';
import { setSearchMode } from './03b-sidebar.js';

// ── Table of Contents & Copy Anchors ─────────────────────────────────────────
toc.replaceChildren();
if (hasHero) {
  const titleLi = document.createElement('li');
  const titleA = document.createElement('a');
  titleA.href = '#';
  titleA.textContent = document.title || 'Untitled';
  titleA.className = 'l1';
  titleA.dataset.target = '__doc-title__';
  titleLi.appendChild(titleA);
  toc.appendChild(titleLi);
}
const mirrorCountByHeadingId = new Map();
if (mirrorBlocks && mirrorBlocks.length > 0) {
  mirrorBlocks.forEach(mb => {
    let nearestHeading = null;
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      if (h.compareDocumentPosition(mb) & Node.DOCUMENT_POSITION_FOLLOWING) {
        nearestHeading = h;
      } else {
        break;
      }
    }
    if (nearestHeading && nearestHeading.id) {
      mirrorCountByHeadingId.set(nearestHeading.id, (mirrorCountByHeadingId.get(nearestHeading.id) || 0) + 1);
    }
  });
}

headings.forEach((heading) => {
  if (!heading.id || !heading.id.trim()) return;
  const isAlert = heading.classList.contains('alert');
  const isItem = heading.classList.contains('item-heading');
  const li = document.createElement('li');
  const a = document.createElement('a');
  const level = isAlert ? 3 : Number(heading.tagName.substring(1));
  a.href = `#${heading.id}`;
  a.textContent = heading.textContent.trim();
  if (isAlert) {
    a.textContent = heading.querySelector('.alert-label')?.textContent.trim() || heading.id;
  }
  a.className = `l${level}` + (isItem ? ' item-link' : '');
  a.dataset.target = heading.id;
  const mCount = mirrorCountByHeadingId.get(heading.id) || 0;
  if (mCount > 0) {
    const badge = document.createElement('span');
    badge.className = 'toc-mirror-badge';
    badge.textContent = `🪞 ${mCount}`;
    badge.title = `${mCount} Mirror ${mCount === 1 ? 'block' : 'blocks'}`;
    a.appendChild(badge);
  }
  li.appendChild(a);
  toc.appendChild(li);

  const anchor = document.createElement('a');
  anchor.className = 'heading-anchor';
  anchor.href = `#${heading.id}`;
  anchor.dataset.target = heading.id;
  anchor.setAttribute('aria-label', 'Copy link to section');
  anchor.textContent = '#';

  if (isAlert) {
    const titleEl = heading.querySelector('.alert-title') || heading;
    titleEl.appendChild(anchor);
  } else {
    heading.appendChild(anchor);
  }
});

const heroH1 = article.querySelector('.hero h1');
if (heroH1) {
  const heroAnchor = document.createElement('a');
  heroAnchor.className = 'heading-anchor';
  heroAnchor.href = '#';
  heroAnchor.dataset.target = '__doc-title__';
  heroAnchor.setAttribute('aria-label', 'Copy link to document title');
  heroAnchor.textContent = '#';
  heroH1.appendChild(heroAnchor);
}

toc.addEventListener('click', (event) => {
  const evTarget = event.target instanceof Element ? event.target : null;
  const link = /** @type {HTMLAnchorElement | null} */ (evTarget?.closest('a[data-target]') ?? null);
  if (!link) return;
  event.preventDefault();
  if (window.innerWidth <= 900) body.classList.remove('nav-open');
  if (body.classList.contains('sidebar-collapsed')) body.classList.remove('nav-open');
  hooks.setTocScrollActive(true);
  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
  if (link.dataset.target === '__doc-title__') {
    window.scrollTo({ top: 0, behavior });
  } else {
    const target = document.getElementById(link.dataset.target);
    if (!target) return;
    target.scrollIntoView({ behavior, block: 'start' });
  }
  hooks.setActive(link.dataset.target);
  onScrollEnd(() => { hooks.setTocScrollActive(false); });
});

article.addEventListener('click', async (event) => {
  const evTarget = event.target instanceof Element ? event.target : null;
  const anchor = /** @type {(HTMLAnchorElement & { _timer?: ReturnType<typeof setTimeout> }) | null} */ (evTarget?.closest('.heading-anchor') ?? null);
  if (!anchor) return;
  event.preventDefault();
  const targetId = anchor.dataset.target || anchor.getAttribute('href')?.replace(/^#/, '');

  if (window.innerWidth <= 900) body.classList.remove('nav-open');
  if (body.classList.contains('sidebar-collapsed')) body.classList.remove('nav-open');
  hooks.setTocScrollActive(true);

  const currentSearch = search ? search.value.trim() : '';
  if (currentSearch) {
    const currentActive = hooks.detectActiveHeading() || (hasHero ? '__doc-title__' : (headings[0]?.id ?? ''));
    backStack.push({
      y: window.scrollY,
      id: currentActive,
      linkEl: anchor,
      label: getSectionLabel(currentActive) || 'Previous section',
      searchQuery: currentSearch
    });
    forwardStack.length = 0;
    updateNavHistoryUI();

    search.value = '';
    hooks.rebuildSearch('');
    hooks.updateClearButton();
    if (window.innerWidth <= 640 && body.classList.contains('search-mode')) {
      setSearchMode(false);
    }
  }

  const behavior = prefersReducedMotion() ? 'auto' : 'smooth';
  const isFirstHeadingNoHero = !hasHero && targetId && headings[0]?.id === targetId;
  let url = location.href.split('#')[0];
  if (targetId === '__doc-title__' || !targetId || isFirstHeadingNoHero) {
    if (targetId === '__doc-title__' || !targetId) {
      window.scrollTo({ top: 0, behavior });
    } else {
      const heading = document.getElementById(targetId);
      if (heading) heading.scrollIntoView({ behavior, block: 'start' });
    }
    hooks.setActive(targetId || '__doc-title__');
  } else {
    const heading = document.getElementById(targetId);
    if (heading) {
      heading.scrollIntoView({ behavior, block: 'start' });
    }
    hooks.setActive(targetId);
    url += `#${targetId}`;
  }
  onScrollEnd(() => { hooks.setTocScrollActive(false); });

  const copied = await copyToClipboard(url);

  if (copied) {
    anchor.textContent = 'Link copied!';
    anchor.classList.add('copied');
  } else {
    anchor.textContent = 'Copy failed';
    anchor.classList.add('copied');
  }
  clearTimeout(anchor._timer);
  anchor._timer = setTimeout(() => {
    anchor.textContent = '#';
    anchor.classList.remove('copied');
  }, 1000);
});
