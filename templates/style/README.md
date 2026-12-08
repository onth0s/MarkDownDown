# Style Partials Cascade Order

`src/util/template-loader.ts` concatenates all `.css` files in this directory in lexicographical filename order:

1. `01-base.css` — CSS custom properties, reset, base typography, custom 2px scrollbars
2. `02-topbar.css` — Sticky header, brand, theme/mode controls, settings & dropdown popovers
3. `03-sidebar.css` — Sidebar container, TOC links, navigation history pill (`.nav-history-bar`)
4. `04-content.css` — Article prose, headings, alerts, code blocks, tables
5. `05-diagrams.css` — SVG diagram & table wrappers, controls, hover/hit states
6. `06-search.css` — Search bar, results list, inline `<mark>` highlights
7. `07-doc-stats.css` — Document statistics modal/popover
8. `08-mirror.css` — Mirror Mode cards, margin pills, alignment probes, reader notes
9. `09-katex.css` — KaTeX display & inline math overflow rules
10. `10-responsive.css` — Viewport breakpoints (`<= 900px`, `<= 640px`) — must follow all component partials
11. `11-print.css` — `@media print` rules — must be last in the cascade
