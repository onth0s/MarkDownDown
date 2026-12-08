// ── Mirror Mode State Persistence & Outcome Helpers ────────────────────────

export const AUDIT_STATUS_META = {
  understood: {
    statusText: "✓ Aligned: Author's distinction understood.",
    statusClass: 'mirror-audit-status aligned',
    exportLabel: "✓ Author's distinction understood",
  },
  misread: {
    statusText: "↻ Clarified: Initial reading corrected upon seeing author's distinction.",
    statusClass: 'mirror-audit-status misread',
    exportLabel: '↻ Misread initially, now clear',
  },
  disagree: {
    statusText: '⚡ Premise Noted: Conceptual distinction understood; underlying premise contested.',
    statusClass: 'mirror-audit-status disagree',
    exportLabel: '⚡ Understood, but premise contested',
  },
};

/** @param {Element | null} statusEl @param {string} action */
export function applyAuditStatus(statusEl, action) {
  const meta = AUDIT_STATUS_META[action];
  if (!(statusEl instanceof HTMLElement) || !meta) return;
  statusEl.hidden = false;
  statusEl.textContent = meta.statusText;
  statusEl.className = meta.statusClass;
}

export function getMirrorStorageKey() {
  return `mdd_mirror_${location.pathname}`;
}

function toSafeRecord(val) {
  const out = Object.create(null);
  if (!val || typeof val !== 'object' || Array.isArray(val)) return out;
  for (const key of Object.keys(val)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = val[key];
  }
  return out;
}

export function getMirrorState() {
  try {
    const raw = localStorage.getItem(getMirrorStorageKey());
    const data = raw ? JSON.parse(raw) : null;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { probes: Object.create(null), notes: Object.create(null) };
    }
    return { probes: toSafeRecord(data.probes), notes: toSafeRecord(data.notes) };
  } catch (_) {
    return { probes: Object.create(null), notes: Object.create(null) };
  }
}

export function saveMirrorState(state) {
  try {
    localStorage.setItem(getMirrorStorageKey(), JSON.stringify(state));
  } catch (_) {}
}

/** @param {string} _mirrorId @param {{ id: string; text: string }} note */
export function createReaderNoteItem(_mirrorId, note) {
  const li = document.createElement('li');
  li.className = 'mirror-reader-note-item';
  li.dataset.noteId = note.id;

  const span = document.createElement('span');
  span.className = 'mirror-reader-note-text';
  span.textContent = note.text;

  const delBtn = document.createElement('button');
  delBtn.type = 'button';
  delBtn.className = 'mirror-reader-note-del';
  delBtn.title = 'Delete note';
  delBtn.setAttribute('aria-label', 'Delete note');
  delBtn.textContent = '×';

  li.appendChild(span);
  li.appendChild(delBtn);
  return li;
}

/** @param {Element} probeCard @param {number} selectedVal */
export function updateProbeOutcome(probeCard, selectedVal) {
  const outcomeEl = probeCard.querySelector('.mirror-probe-outcome');
  const badgeEl = probeCard.querySelector('.mirror-outcome-badge');
  if (!(outcomeEl instanceof HTMLElement) || !badgeEl) return { outcome: 'unanswered', aligned: false };

  outcomeEl.hidden = false;
  if (typeof selectedVal !== 'number' || selectedVal < 0) {
    badgeEl.textContent = 'ℹ Reference View: No option selected.';
    badgeEl.className = 'mirror-outcome-badge neutral';
    probeCard.querySelectorAll('.mirror-outcome-exp-item').forEach(el => {
      if (el instanceof HTMLElement) el.hidden = true;
    });
    return { outcome: 'unanswered', aligned: false };
  }

  const radio = probeCard.querySelector(`input[type="radio"][value="${selectedVal}"]`);
  const isAligned = radio instanceof HTMLElement ? radio.dataset.aligned === 'true' : false;

  if (isAligned) {
    badgeEl.textContent = "✓ Aligned with Author's Meaning";
    badgeEl.className = 'mirror-outcome-badge matched';
  } else {
    badgeEl.textContent = '⚡ Divergence Detected';
    badgeEl.className = 'mirror-outcome-badge diverged';
  }

  let hasExp = false;
  probeCard.querySelectorAll('.mirror-outcome-exp-item').forEach(el => {
    if (!(el instanceof HTMLElement)) return;
    const isTarget = el.dataset.optIdx === String(selectedVal);
    el.hidden = !isTarget;
    if (isTarget) hasExp = true;
  });

  const expContainer = probeCard.querySelector('.mirror-outcome-explanations');
  if (expContainer instanceof HTMLElement) {
    expContainer.hidden = !hasExp;
  }

  return { outcome: isAligned ? 'matched' : 'diverged', aligned: isAligned };
}
