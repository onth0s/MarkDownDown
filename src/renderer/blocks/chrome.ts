/**
 * Action chrome (download buttons, raw/rendered toggle, copy button) for .code-wrap blocks.
 */

export const DOWNLOAD_BTNS_HTML =
  '<div class="code-actions">' +
  '<button class="download-btn" data-format="svg" type="button" aria-label="Download SVG" title="Download SVG">' +
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
  '<span>SVG</span></button>' +
  '<button class="download-btn" data-format="jpg" type="button" aria-label="Download JPG" title="Download JPG">' +
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>' +
  '<span>JPG</span></button>' +
  '</div>';

export const VIEW_TOGGLE_BTN_HTML =
  '<button class="view-toggle-btn" type="button" aria-label="Show raw DSL" title="Show raw DSL">' +
  '<svg class="view-toggle-icon" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>' +
  '<span class="view-toggle-text">Raw</span>' +
  '</button>';

/** Build the header/action chrome for a .code-wrap graphic block. */
export function buildGraphicChrome(titleEscaped: string, hasPre = true): string {
  let headerHtml = '';
  let prefix = DOWNLOAD_BTNS_HTML;
  if (hasPre) prefix += VIEW_TOGGLE_BTN_HTML;
  if (titleEscaped.trim()) {
    headerHtml = `<div class="code-title-bar"><span class="code-title-text">${titleEscaped.trim()}</span><button class="copy-btn in-title-bar" type="button">Copy</button></div>`;
  } else {
    prefix += '<button class="copy-btn" type="button">Copy</button>';
  }
  return headerHtml + prefix;
}
