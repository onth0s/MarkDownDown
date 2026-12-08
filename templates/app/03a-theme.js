import { root, settings, setTheme, setAccent, closeAllPopovers } from './01-core.js';

// ── Theme / Appearance ─────────────────────────────────────────────────────
document.getElementById('themeBtn')?.addEventListener('click', () => {
  setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
});

const settingsBtn = document.getElementById('settingsBtn');
const menuBtn = document.getElementById('menuBtn');
const dropdownMenu = document.getElementById('dropdownMenu');

export function closeDropdownMenu() {
  if (dropdownMenu) dropdownMenu.classList.remove('open');
  if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
}

if (settingsBtn) {
  settingsBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const wasOpen = settings?.classList.contains('open');
    closeAllPopovers();
    if (settings && !wasOpen) {
      settings.classList.add('open');
      settingsBtn.setAttribute('aria-expanded', 'true');
      settings.querySelector('input, button')?.focus();
    }
  });
}

if (menuBtn && dropdownMenu) {
  menuBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const wasOpen = dropdownMenu.classList.contains('open');
    closeAllPopovers();
    if (!wasOpen) {
      dropdownMenu.classList.add('open');
      menuBtn.setAttribute('aria-expanded', 'true');
      dropdownMenu.querySelector('[role="menuitem"]')?.focus();
    }
  });

  dropdownMenu.addEventListener('keydown', (event) => {
    const items = [...dropdownMenu.querySelectorAll('[role="menuitem"]')].filter(
      el => !el.hidden && getComputedStyle(el).display !== 'none'
    );
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0].focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1].focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closeDropdownMenu();
      menuBtn.focus();
    }
  });
}

let pickerRaf = 0;
let pendingPickerVal = '';
document.getElementById('colorPicker')?.addEventListener('input', e => {
  pendingPickerVal = e.target.value;
  if (pickerRaf) return;
  pickerRaf = requestAnimationFrame(() => {
    pickerRaf = 0;
    setAccent(pendingPickerVal);
  });
});
document.querySelectorAll('.swatch').forEach(s =>
  s.addEventListener('click', () => setAccent(s.dataset.color))
);
