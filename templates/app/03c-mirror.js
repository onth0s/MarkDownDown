import { body, article, mirrorBlocks, setMode, downloadBlob, closeAllPopovers, scrollBehavior } from './01-core.js';
import { slugify } from '../../src/util/slugify.ts';
import {
  AUDIT_STATUS_META,
  applyAuditStatus,
  getMirrorStorageKey,
  getMirrorState,
  saveMirrorState,
  createReaderNoteItem,
  updateProbeOutcome,
} from './03c-mirror-store.js';

// ── Mirror Mode Controls & State Persistence ────────────────────────────────
const modeReadBtn = document.getElementById('modeReadBtn');
const modeMirrorBtn = document.getElementById('modeMirrorBtn');
if (modeReadBtn) {
  modeReadBtn.addEventListener('click', () => setMode('read'));
}
if (modeMirrorBtn) {
  modeMirrorBtn.addEventListener('click', () => setMode('mirror'));
}

// Alt+M shortcut to toggle between Read and Mirror modes
document.addEventListener('keydown', (e) => {
  if (e.altKey && (e.key === 'm' || e.key === 'M') && !e.ctrlKey && !e.metaKey) {
    if (typeof mirrorBlocks !== 'undefined' && mirrorBlocks.length > 0) {
      e.preventDefault();
      const currentMode = body.dataset.mode === 'mirror' ? 'read' : 'mirror';
      setMode(currentMode);
    }
  }
});

// Delegated event listener for mirror block interactions
article?.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  // 0a. Subtle gutter dot anchor in Read Mode
  const dot = /** @type {HTMLElement | null} */ (target.closest('.mirror-anchor-dot'));
  if (dot) {
    e.preventDefault();
    const mirrorId = dot.dataset.mirrorTarget || (dot.getAttribute('href') || '').replace(/^#/, '');
    const block = document.getElementById(mirrorId);
    if (block) {
      block.classList.add('is-peek-open');
      block.querySelector('.mirror-margin-pill')?.setAttribute('aria-expanded', 'true');
      block.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    }
    return;
  }

  // 0b. Target locator jump button in Mirror card header
  const locator = /** @type {HTMLElement | null} */ (target.closest('.mirror-target-locator'));
  if (locator) {
    e.preventDefault();
    const targetId = locator.dataset.targetId || (locator.getAttribute('href') || '').replace(/^#/, '');
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      targetEl.classList.remove('target-highlight');
      void targetEl.offsetWidth;
      targetEl.classList.add('target-highlight');
      setTimeout(() => { targetEl.classList.remove('target-highlight'); }, 1600);
    }
    return;
  }

  // 1. Margin pill toggle in Read Mode
  const pill = target.closest('.mirror-margin-pill');
  if (pill) {
    e.preventDefault();
    const block = pill.closest('.mirror-block');
    if (block) {
      const open = block.classList.toggle('is-peek-open');
      pill.setAttribute('aria-expanded', String(open));
    }
    return;
  }

  // 2. Card close button in peek view
  const closeBtn = target.closest('.mirror-card-close-btn');
  if (closeBtn) {
    e.preventDefault();
    const block = closeBtn.closest('.mirror-block');
    if (block) {
      block.classList.remove('is-peek-open');
    }
    return;
  }

  // 3. Probe evaluation button
  const evalBtn = target.closest('.mirror-eval-btn');
  if (evalBtn) {
    e.preventDefault();
    const probeCard = /** @type {HTMLElement | null} */ (evalBtn.closest('.mirror-probe-card'));
    if (!probeCard) return;
    const probeId = probeCard.dataset.probeId || probeCard.id;
    const reveal = probeCard.querySelector('.mirror-probe-reveal');
    if (reveal instanceof HTMLElement) {
      reveal.hidden = false;
    }
    const selectedRadio = /** @type {HTMLInputElement | null} */ (probeCard.querySelector('input[type="radio"]:checked'));
    const selectedVal = selectedRadio ? Number(selectedRadio.value) : -1;
    const { outcome } = updateProbeOutcome(probeCard, selectedVal);

    const state = getMirrorState();
    if (!state.probes[probeId]) state.probes[probeId] = {};
    state.probes[probeId].revealed = true;
    if (selectedVal >= 0) {
      state.probes[probeId].selectedOption = selectedVal;
      state.probes[probeId].outcome = outcome;
    }
    state.probes[probeId].updatedAt = new Date().toISOString();
    saveMirrorState(state);
    return;
  }

  // 4. Self-audit buttons (Understood vs Misread vs Disagree)
  const auditBtn = /** @type {HTMLElement | null} */ (target.closest('.mirror-audit-btn'));
  if (auditBtn) {
    e.preventDefault();
    const probeCard = /** @type {HTMLElement | null} */ (auditBtn.closest('.mirror-probe-card'));
    if (!probeCard) return;
    const probeId = auditBtn.dataset.probe || probeCard.dataset.probeId || probeCard.id;
    const action = auditBtn.dataset.action;
    const actionsGroup = probeCard.querySelector('.mirror-audit-actions');
    if (actionsGroup) {
      actionsGroup.querySelectorAll('.mirror-audit-btn').forEach(b => b.classList.remove('active'));
    }
    auditBtn.classList.add('active');

    const statusEl = probeCard.querySelector('.mirror-audit-status');
    applyAuditStatus(statusEl, action);

    const state = getMirrorState();
    if (!state.probes[probeId]) state.probes[probeId] = {};
    state.probes[probeId].auditStatus = action;
    state.probes[probeId].updatedAt = new Date().toISOString();
    saveMirrorState(state);
    return;
  }

  // 5. Reader notes toggle button
  const toggleBtn = target.closest('.mirror-reader-toggle-btn');
  if (toggleBtn) {
    e.preventDefault();
    const section = toggleBtn.closest('.mirror-reader-section');
    if (!section) return;
    const bodyEl = section.querySelector('.mirror-reader-body');
    if (!(bodyEl instanceof HTMLElement)) return;
    const isClosed = bodyEl.hidden;
    bodyEl.hidden = !isClosed;
    toggleBtn.setAttribute('aria-expanded', String(isClosed));
    toggleBtn.textContent = isClosed ? '− Cancel' : '+ Add Question';
    if (isClosed) {
      const input = bodyEl.querySelector('.mirror-reader-input');
      if (input instanceof HTMLElement) input.focus();
    }
    return;
  }

  // 6. Reader notes submit button
  const submitBtn = target.closest('.mirror-reader-submit-btn');
  if (submitBtn) {
    e.preventDefault();
    const section = /** @type {HTMLElement | null} */ (submitBtn.closest('.mirror-reader-section'));
    if (!section) return;
    const mirrorId = section.dataset.parentMirror || section.closest('.mirror-block')?.id;
    const input = /** @type {HTMLInputElement | HTMLTextAreaElement | null} */ (section.querySelector('.mirror-reader-input'));
    const text = input ? input.value.trim() : '';
    if (!text || !mirrorId) return;

    const note = {
      id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text,
      createdAt: new Date().toISOString()
    };

    const state = getMirrorState();
    if (!state.notes) state.notes = {};
    if (!Array.isArray(state.notes[mirrorId])) state.notes[mirrorId] = [];
    state.notes[mirrorId].push(note);
    saveMirrorState(state);

    const list = section.querySelector('.mirror-reader-notes-list');
    if (list) {
      list.appendChild(createReaderNoteItem(mirrorId, note));
    }

    input.value = '';
    const bodyEl = section.querySelector('.mirror-reader-body');
    if (bodyEl instanceof HTMLElement) bodyEl.hidden = true;
    const toggle = section.querySelector('.mirror-reader-toggle-btn');
    if (toggle) {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = '+ Add Question';
    }
    return;
  }

  // 7. Reader note delete button
  const delBtn = target.closest('.mirror-reader-note-del');
  if (delBtn) {
    e.preventDefault();
    const item = /** @type {HTMLElement | null} */ (delBtn.closest('.mirror-reader-note-item'));
    const section = /** @type {HTMLElement | null} */ (delBtn.closest('.mirror-reader-section'));
    if (!item || !section) return;
    const noteId = item.dataset.noteId;
    const mirrorId = section.dataset.parentMirror || section.closest('.mirror-block')?.id;
    if (noteId && mirrorId) {
      const state = getMirrorState();
      if (state.notes && Array.isArray(state.notes[mirrorId])) {
        state.notes[mirrorId] = state.notes[mirrorId].filter(n => n.id !== noteId);
        saveMirrorState(state);
      }
    }
    item.remove();
    return;
  }
});

// Radio change listener for probe options
article?.addEventListener('change', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  const radio = /** @type {HTMLInputElement | null} */ (target?.closest('.mirror-probe-card input[type="radio"]') ?? null);
  if (radio) {
    const probeCard = /** @type {HTMLElement | null} */ (radio.closest('.mirror-probe-card'));
    if (!probeCard) return;
    const probeId = probeCard.dataset.probeId || probeCard.id;
    const val = Number(radio.value);
    const state = getMirrorState();
    if (!state.probes[probeId]) state.probes[probeId] = {};
    state.probes[probeId].selectedOption = val;

    const reveal = probeCard.querySelector('.mirror-probe-reveal');
    if (reveal instanceof HTMLElement && !reveal.hidden) {
      const { outcome } = updateProbeOutcome(probeCard, val);
      state.probes[probeId].outcome = outcome;
    }
    saveMirrorState(state);
  }
});

// Settings: Reset progress button
const resetMirrorBtn = document.getElementById('resetMirrorBtn');
if (resetMirrorBtn) {
  resetMirrorBtn.addEventListener('click', () => {
    try {
      localStorage.removeItem(getMirrorStorageKey());
    } catch (_) {}

    // Reset probe cards
    document.querySelectorAll('.mirror-probe-card').forEach(card => {
      card.querySelectorAll('input[type="radio"]').forEach(r => { if (r instanceof HTMLInputElement) r.checked = false; });
      const reveal = card.querySelector('.mirror-probe-reveal');
      if (reveal instanceof HTMLElement) reveal.hidden = true;
      const outcome = card.querySelector('.mirror-probe-outcome');
      if (outcome instanceof HTMLElement) outcome.hidden = true;
      card.querySelectorAll('.mirror-audit-btn').forEach(b => b.classList.remove('active'));
      const statusEl = card.querySelector('.mirror-audit-status');
      if (statusEl instanceof HTMLElement) {
        statusEl.hidden = true;
        statusEl.textContent = '';
      }
    });

    // Reset reader notes
    document.querySelectorAll('.mirror-reader-notes-list').forEach(list => {
      list.replaceChildren();
    });

    const orig = resetMirrorBtn.textContent;
    resetMirrorBtn.textContent = 'Progress reset!';
    setTimeout(() => { resetMirrorBtn.textContent = orig; }, 1500);
  });
}

// Restore saved mirror state on load
function initMirrorState() {
  const state = getMirrorState();
  if (state.probes) {
    for (const [probeId, pState] of Object.entries(state.probes)) {
      if (!pState || typeof pState !== 'object') continue;
      const probeCard = document.getElementById(probeId);
      if (!probeCard) continue;
      if (Number.isInteger(pState.selectedOption) && pState.selectedOption >= 0) {
        const radio = probeCard.querySelector(`input[type="radio"][value="${pState.selectedOption}"]`);
        if (radio instanceof HTMLInputElement) radio.checked = true;
      }
      if (pState.revealed) {
        const revealEl = probeCard.querySelector('.mirror-probe-reveal');
        if (revealEl instanceof HTMLElement) {
          revealEl.hidden = false;
          updateProbeOutcome(probeCard, pState.selectedOption);
        }
      }
      if (Object.hasOwn(AUDIT_STATUS_META, pState.auditStatus)) {
        const auditBtn = probeCard.querySelector(`.mirror-audit-btn[data-action="${pState.auditStatus}"]`);
        const statusEl = probeCard.querySelector('.mirror-audit-status');
        if (auditBtn) auditBtn.classList.add('active');
        applyAuditStatus(statusEl, pState.auditStatus);
      }
    }
  }

  if (state.notes) {
    for (const [mirrorId, notes] of Object.entries(state.notes)) {
      const mirrorBlock = document.getElementById(mirrorId);
      if (!mirrorBlock || !Array.isArray(notes)) continue;
      const list = mirrorBlock.querySelector('.mirror-reader-notes-list');
      if (!list) continue;
      list.replaceChildren();
      notes.forEach(note => {
        list.appendChild(createReaderNoteItem(mirrorId, note));
      });
    }
  }
}

initMirrorState();

function downloadTextFile(filename, text) {
  downloadBlob(new Blob([text], { type: 'text/markdown;charset=utf-8' }), filename);
}

function generateMirrorAuditMarkdown() {
  const docTitle = document.title || 'Document';
  const state = getMirrorState();
  const probeCards = Array.from(document.querySelectorAll('.mirror-probe-card'));
  const mirrorBlocks = Array.from(document.querySelectorAll('.mirror-block'));

  let completedProbes = 0;
  let matchedProbes = 0;
  let divergedProbes = 0;
  let totalNotes = 0;

  for (const pState of Object.values(state.probes || {})) {
    if (typeof pState.selectedOption === 'number' && pState.selectedOption >= 0) {
      completedProbes++;
      if (pState.outcome === 'matched') matchedProbes++;
      else if (pState.outcome === 'diverged') divergedProbes++;
    }
  }

  for (const notesList of Object.values(state.notes || {})) {
    if (Array.isArray(notesList)) totalNotes += notesList.length;
  }

  const lines = [
    `# Semantic Audit & Reader Notes: ${docTitle}`,
    '',
    `*Generated on ${new Date().toLocaleString()} by Markdown++ Mirror Mode*`,
    '',
    '## Executive Summary',
    `- **Total Alignment Probes**: ${probeCards.length}`,
    `- **Probes Completed**: ${completedProbes} / ${probeCards.length}`,
    `- **Author Aligned**: ${matchedProbes}`,
    `- **Diverged**: ${divergedProbes}`,
    `- **Reader Questions & Notes Logged**: ${totalNotes}`,
    '',
    '---',
    '',
    '## Semantic Alignment Probes',
    '',
  ];

  if (probeCards.length === 0) {
    lines.push('_No semantic alignment probes found in this document._', '');
  } else {
    probeCards.forEach((card, idx) => {
      const probeId = (card instanceof HTMLElement ? card.dataset.probeId : undefined) || card.id;
      const claim = card.querySelector('.mirror-probe-claim')?.textContent?.trim() || '';
      const pState = (state.probes && state.probes[probeId]) || {};
      const parentBlock = /** @type {HTMLElement | null} */ (card.closest('.mirror-block'));
      const targetRef = parentBlock?.dataset?.target || parentBlock?.dataset?.targetId || '';
      const blockTitle = parentBlock?.querySelector('.mirror-card-heading')?.textContent?.trim() || `Probe #${idx + 1}`;

      lines.push(`### ${idx + 1}. ${blockTitle}`);
      if (targetRef) lines.push(`- **Target Passage**: \`#${targetRef}\``);
      lines.push(`- **Claim**: ${claim}`);

      if (typeof pState.selectedOption === 'number' && pState.selectedOption >= 0) {
        const radio = card.querySelector(`input[type="radio"][value="${pState.selectedOption}"]`);
        const optText = radio ? radio.closest('.mirror-option')?.querySelector('.mirror-option-text')?.textContent?.trim() : '';
        lines.push(`- **Reader Selection**: "${optText}"`);
        const outcomeLabel = pState.outcome === 'matched' ? "✓ Aligned with Author's Meaning" : '⚡ Divergence Detected';
        lines.push(`- **Outcome**: ${outcomeLabel}`);
        if (pState.auditStatus) {
          const meta = AUDIT_STATUS_META[pState.auditStatus];
          lines.push(`- **Self-Audit**: ${meta ? meta.exportLabel : pState.auditStatus}`);
        }
      } else {
        lines.push(`- **Reader Selection**: _Not answered_`);
      }

      const authorMeaning = card.querySelector('.mirror-author-content')?.textContent?.trim();
      if (authorMeaning) {
        lines.push(`- **Author's Declared Meaning**: ${authorMeaning}`);
      }
      const divergence = card.querySelector('.mirror-divergence-content')?.textContent?.trim();
      if (divergence) {
        lines.push(`- **Divergence Note**: ${divergence}`);
      }

      lines.push('');
    });
  }

  lines.push('---', '', '## Reader Questions & Notes', '');

  let hasNotes = false;
  mirrorBlocks.forEach((block) => {
    const mirrorId = block.id;
    const notes = (state.notes && state.notes[mirrorId]) || [];
    if (notes.length > 0) {
      hasNotes = true;
      const blockTitle = block.querySelector('.mirror-card-heading')?.textContent?.trim() || mirrorId;
      lines.push(`### Under "${blockTitle}"`);
      notes.forEach((n) => {
        const dateStr = n.createdAt ? new Date(n.createdAt).toLocaleDateString() : '';
        lines.push(`- ${dateStr ? `*(${dateStr})* ` : ''}${n.text}`);
      });
      lines.push('');
    }
  });

  if (!hasNotes) {
    lines.push('_No reader notes recorded for this document._', '');
  }

  return lines.join('\n');
}

function handleMirrorAuditExport() {
  const mdText = generateMirrorAuditMarkdown();
  const slug = slugify(document.title || 'document') || 'document';
  downloadTextFile(`${slug}-mirror-audit.md`, mdText);
}

const exportMirrorMenuBtn = document.getElementById('exportMirrorMenuBtn');
if (exportMirrorMenuBtn) {
  exportMirrorMenuBtn.addEventListener('click', (ev) => {
    ev.preventDefault();
    closeAllPopovers();
    handleMirrorAuditExport();
  });
}

// Keyboard navigation for Mirror Mode (J/K between blocks, 1-9 to select probe options)
document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const activeTag = document.activeElement ? document.activeElement.tagName.toLowerCase() : '';
  if (activeTag === 'input' || activeTag === 'textarea' || (document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable)) return;

  if (document.body.dataset.mode === 'mirror') {
    const blocks = Array.from(document.querySelectorAll('.mirror-block'));
    if (!blocks.length) return;

    if (e.key === 'j' || e.key === 'J') {
      e.preventDefault();
      const currentScroll = window.scrollY + 80;
      const nextBlock = blocks.find((b) => b.getBoundingClientRect().top + window.scrollY > currentScroll);
      if (nextBlock) {
        nextBlock.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      }
      return;
    }

    if (e.key === 'k' || e.key === 'K') {
      e.preventDefault();
      const currentScroll = window.scrollY - 80;
      const prevBlock = [...blocks].reverse().find((b) => b.getBoundingClientRect().top + window.scrollY < currentScroll);
      if (prevBlock) {
        prevBlock.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
      }
      return;
    }

    if (/^[1-9]$/.test(e.key)) {
      const optIdx = parseInt(e.key, 10) - 1;
      const probeCards = Array.from(document.querySelectorAll('.mirror-probe-card'));
      const activeCard =
        probeCards.find((card) => {
          const rect = card.getBoundingClientRect();
          return rect.top >= 0 && rect.top <= window.innerHeight * 0.75;
        }) || probeCards[0];

      if (activeCard) {
        const radio = activeCard.querySelector(`input[type="radio"][value="${optIdx}"]`);
        if (radio instanceof HTMLInputElement) {
          e.preventDefault();
          radio.checked = true;
          radio.dispatchEvent(new Event('change', { bubbles: true }));
          radio.focus();
        }
      }
    }
  }
});
