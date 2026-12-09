---
title: "Markdown++ (MarkDownDown)"
accent: "#3b82f6"
theme: "dark"
---

# Markdown++ (`.mdd`)

> [!NOTE]
> **Markdown++** (packaged as `markdowndown` / `mdd`) is GitHub-Flavored Markdown (GFM) extended with native wikilinks, interactive SVG diagram DSLs, SVG pipe tables, YAML frontmatter, item headings, and standalone HTML compilation.

---

## Table of Contents

- [[Overview]]
- [[Key Features]]
- [[Dual-Mode Experience: Read & Mirror]]
- [[Compilation Architecture]]
- [[Installation & Quick Start]]
- [[CLI Usage]]
- [[Syntax Reference]]
  - [[YAML Frontmatter]]
  - [[Wikilinks & Heading Resolution]]
  - [[Diagram DSL]]
  - [[Table DSL]]
  - [[Mirror Mode Blocks]]
  - [[Callout Alerts]]
- [[Development & Testing]]
- [[License]]

---

## Overview

Markdown++ (`.mdd`) extends standard GitHub Flavored Markdown with first-class authoring primitives designed for technical specs, complex documentation, and interactive systems design. 

Unlike traditional static site generators, Markdown++ produces self-contained or cleanly split HTML packages with zero external runtime dependencies, built-in search with SVG element highlighting, responsive navigation, and theme customization.

---

## Key Features

- **Dual-Mode Artifact (Read Mode & Mirror Mode)**: Seamlessly switch between a publication-grade reading experience and a document-native semantic audit layer with interactive author probes and divergence analysis.
- **Native Wikilinks (`[[str]]` and `[[str|alias]]`)**: 4-pass fuzzy heading resolver (exact, normalized, prefix/substring, Levenshtein edit distance) and adjacent asset resolution.
- **Native Multifile Stitching (`[[path/to/file.md]]`)**: Standalone `.md`/`.mdd` wikilink lines transclude modular chapters in place with child frontmatter stripping, optional `|+N` heading shifts, and cycle detection.
- **Embedded Diagram DSL (` ```diagram `)**: Declarative flowchart syntax compiled directly into responsive SVG nodes with title/subtitle splits and search highlighting.
- **Embedded Table DSL (` ```table `)**: GFM pipe table syntax rendered as interactive SVGs with custom headers and search match synchronization.
- **Self-Contained & Split Distribution**: Output as a single standalone HTML file (`--single`) with base64 assets and inlined styles/scripts, or a modular directory (`--split`).
- **Interactive Search & Navigation**: Pre-rendered SVGs and mirror cards participate directly in document search and table-of-contents navigation. Search also matches text inside fenced code blocks and inline code — with hits highlighted in place and cycleable Prev / Next results.
- **Byte-Exact Source Recovery**: Every artifact embeds a pruned skeleton of the document's structure, so right-clicking the logo downloads the original `.mdd` back from the HTML alone — verified offline by `mdd --check`.

---

## Dual-Mode Experience: Read & Mirror

Markdown++ produces a dual-mode interactive artifact:

> [!NOTE]
> **Mirror Mode** is a reader-side semantic audit in which the reader reconstructs the author's explicitly stated conceptual map, answers targeted probes about it, and exposes divergences between the reader's reconstruction and the author's declared meaning.

1. **Read Mode**: Full publication reading experience with GFM markdown, native wikilinks, interactive SVG diagram DSL, SVG pipe tables, sidebar TOC, client-side search with SVG highlighting, and theme customization. Where mirror material exists, discrete margin pills and subtle passage gutter dots (`.mirror-anchor-dot`) allow the reader to peek at mirror material in context without cluttering the main flow.
2. **Mirror Mode**: A second document-native interaction layer over the document. It lets the author and reader explicitly interrogate the text and each other about meaning.
   - **Semantic Alignment Probes**: Evaluates candidate interpretations against the author's declared distinction, providing instant matched/diverged feedback, option explanations, and a three-way self-audit ("✓ I understand the author's distinction", "↻ I misread it, now clear", "⚡ I understand, but disagree with the premise").
   - **Passage Anchoring (`TARGET:`)**: Binds probes directly to specific passages or headings with bidirectional navigation and highlight pulses.
   - **Contextual Q&A & FAQs**: Question-and-answer pairs attached to sections or passages with full inline markdown support.
   - **Reader Question Logging & Markdown Export**: Readers can record persistent notes and questions within each mirror block, and export their complete audit as a clean Markdown report.
   - **Keyboard Navigation**: Switch modes with <kbd>Alt</kbd>+<kbd>M</kbd>, jump between mirror blocks in Mirror Mode with <kbd>J</kbd> / <kbd>K</kbd>, and pick options with <kbd>1</kbd>–<kbd>9</kbd>.
   - **Zero-Friction Privacy**: Probe responses and reader queries persist privately in browser `localStorage` with instant reset available anytime in settings.

---

## Compilation Architecture

```diagram 
TITLE: Markdown++ Compilation Pipeline 
INPUT["Input .mdd Document — Source file with frontmatter, wikilinks, diagrams & tables"]
FRONT["Frontmatter Parser — Extracts title, accent, assets_dir & styling options"]
LEX["Lexer & Tokenizer — markdown-it core tokens, wikilink & fence rules"]
RESOLVE["Fuzzy Link & Asset Resolver — 4-pass heading matching + assets directory scan"]
RENDER["Renderer — GFM to HTML, diagram & table ASTs to SVG"]
ASSEMBLE["Output Assembler — Inlines/links scripts, styles, base64 images into shell"]
OUTPUT["HTML Output — Standalone single-file or split distribution"]

INPUT --> FRONT
FRONT --> LEX
LEX --> RESOLVE
RESOLVE --> RENDER
RENDER --> ASSEMBLE
ASSEMBLE --> OUTPUT
```

---

## Installation & Quick Start

### Global Installation / Link

```powershell
npm install -g markdowndown
```

Or run directly with `npx`:

```powershell
npx markdowndown input.mdd --single -o output.html
```

### Fast CLI Alias

```powershell
mdd input.mdd -o dist/
```

---

## CLI Usage

Markdown++ provides `mdd` and `markdowndown` CLI binaries:

```powershell
mdd <input.mdd> [options]
```

```table
TITLE: Markdown++ CLI Options
| Flag | Type | Description |
| -o, --output <path> | string | Output file (when --single) or directory (when --split) |
| --single | flag | Emit single self-contained HTML file with inlined assets (default: true) |
| --split | flag | Emit modular folder with separate HTML, CSS, JS, and assets (default: false) |
| --assets-dir <path> | string | Custom assets directory for wikilink asset resolution |
| --no-diagrams | flag | Skip rendering diagram fences to SVG |
| --no-tables | flag | Skip rendering table fences to SVG |
| --minify | flag | Minify CSS/JS/HTML in monolithic export (default: true) |
| --no-minify | flag | Disable minification in monolithic export |
| -L, --logo [path] | string/flag | Custom brand logo and dynamic favicon (auto-detects if single .svg exists) |
| --pdf [path] | string/flag | Export directly to PDF via headless Chrome/Edge |
| --pdf-theme <theme> | string | Theme for PDF export (`dark` or `light`) |
| --allow-external-paths | flag | Allow frontmatter paths (`assets_dir`, `custom_css`, `custom_js`, `logo`) outside the input directory |
| -F, --force | flag | Force overwrite without confirmation prompt |
| --check | flag | Verify the source can be recovered byte-for-byte from the artifact |
| -v, --verbose | flag | Enable verbose compiler logging |
| --debug | flag | Dump full error stack traces on failure |
| --spec | flag | Print the full MD++ language specification and exit |
| -V, --version | flag | Output the version number |
| -h, --help | flag | Display CLI help and options |
```

### Examples

**Compile to a single self-contained HTML page:**
```powershell
mdd docs/spec.mdd --single -o dist/spec.html
```

**Compile to a split directory structure:**
```powershell
mdd docs/spec.mdd --split -o dist/spec-site/
```

### Downloading the Source

Every artifact carries enough of the document's structure to rebuild the original `.mdd` **byte-for-byte** from the HTML alone. **Right-click the logo in the top-left of the sticky header** and the file downloads, always named after the source with a `.mdd` extension — `README.md` comes back as `README.mdd`. There is no button and no dialog — the right-click is the whole interface, and nothing appears in the page unless the user asks for it.

`mdd --check` ratifies the exact same reconstruction offline, which is what makes the download trustworthy: it recompiles, recovers the source from the rendered HTML, and compares hashes.

```powershell
mdd input.mdd --check
```

```
SEMANTIC: PASS | byte PASS | fences 13/13 | slots 317/runs 317 | 14381 B -> 14381 B
```

Byte identity is the bar, not semantic equivalence: the file you get back is the file you wrote, down to trailing spaces and line endings.

> [!WARNING]
> **Windows may refuse to open the downloaded file.** A file saved from a page opened off disk picks up the Mark of the Web — an NTFS alternate data stream named `Zone.Identifier` with `ZoneId=4` — and Windows then blocks it for programs that honor the attachment policy ("These files can't be opened"). The stamp is written by the browser and the OS from the page's origin zone at save time; no page-side code can suppress it or detect it, and it is not a property of the file's content, its name, or its encoding.
>
> The mark is only advisory to code: `$DATA` and `Zone.Identifier` are separate streams, so PowerShell, .NET, Node, and most editors read the file normally and hash it correctly. It is shell-launched GUI programs that honor the policy. Clear it once, with `Unblock-File` or by ticking **Unblock** on the file's Properties dialog:

```powershell
Unblock-File "$env:USERPROFILE\Downloads\input.mdd"
```

---

## Syntax Reference

### YAML Frontmatter

Documents can start with an optional YAML block delimited by `---`:

```yaml
---
title: "System Architecture Specification"
accent: "#2563eb"
theme: "dark" # or "light"
bg_lum: "0.0 : 0.95" # or bg_lum: { dark: 0.0, light: 0.95 }
assets_dir: "./assets"
custom_css: "./theme.css"
custom_js: "./analytics.js"
---
```

> [!NOTE]
> Path keys (`assets_dir`, `custom_css`, `custom_js`, `logo`) are confined to the input document's directory by default; pass `--allow-external-paths` to override.

### Wikilinks & Heading Resolution

Wikilinks link directly to headings or local assets:

- **Self-referencing link**: `[[Architecture]]` (resolves to heading matching `Architecture`)
- **Aliased link**: `[[Architecture|System Layout]]`
- **Asset link**: `[[diagram.png]]` or `[[figures/flow.svg]]`
- **Escaping**: `\[[literal]]` or `` `[[code]]` ``

The resolver operates in 4 passes against headings:
1. **Exact match**: Case-sensitive match.
2. **Normalized match**: Case-insensitive with normalized whitespace and punctuation stripped.
3. **Substring match**: Prefix or containment matching.
4. **Levenshtein distance**: Fuzzy typo tolerance based on length threshold.

### Multifile Stitching

Place `[[path/to/file.md]]` or `[[path/to/file.mdd]]` on its own line to stitch modular files into a single compiled document (child YAML frontmatter is stripped automatically, and `|+N` shifts child heading levels):

```markdown
[[src/01_intro.md]]

---

[[src/02_architecture.md|+1]]
```

Inline references inside prose (e.g. `See [[docs/guide.md]].`) remain standard hyperlinks. Included paths are confined to the entry file's directory by default unless `--allow-external-paths` is passed.

### Diagram DSL

Fenced code block with `diagram`:

````markdown
```diagram LR
TITLE: Authentication Flow
CLIENT["Client App — Browser / Mobile"]
GATEWAY["API Gateway — Rate limiting & TLS"]
AUTH["Auth Service — JWT validation"]
CLIENT -->|HTTPS Request| GATEWAY
GATEWAY -->|Validate Token| AUTH
```
````

- **Fence Direction Argument**: Declare direction directly on the fence info string: ` ```diagram LR `, ` ```diagram TB `, ` ```diagram RL `, ` ```diagram BT `.
- **Zero-Boilerplate Auto-Layout**: Omit direction (` ```diagram `) to use intelligent dynamic auto-layout.
- **In-Body Direction**: Bare `LR` / `TB` or directive `DIRECTION: LR` also supported.
- **Node Shapes**: `[Rectangle]` (default), `(Rounded)`, `{Diamond}`.
- **Title–Subtitle Split**: `["Title — Subtitle"]` uses em-dash ` — ` to format primary and secondary labels.
- **Edge Types**: Directed `-->`, undirected `---`, and labeled `-->|label|`.

### Table DSL

Fenced code block with `table`:

````markdown
```table
TITLE: Benchmark Results
| Engine | Latency (p95) | Memory Usage |
| Markdown++ | 12ms | 24MB |
| Standard AST | 45ms | 86MB |
```
````

### Mirror Mode Blocks

Fenced code block with `mirror` (supports subkind hints `qa`, `faq`, `probe`, or `clarification`):

**Q&A / FAQ Block:**
````markdown
```mirror qa
TITLE: Architecture Q&A
Q: Why are SVG tables preferred over standard HTML tables?
A: SVG tables ensure 100% consistent typography, custom scrollbars, and synchronized search highlighting matching the diagram subsystem.

Q: Can wikilinks point to headings inside diagrams?
A: Yes, the 4-pass fuzzy resolver indexes all diagram node labels and heading anchors.
```
````

**Semantic Alignment Probe Block:**
````markdown
```mirror probe
TITLE: Dual-Mode Artifact Conception
TARGET: [[Dual-Mode Experience: Read & Mirror]]
PROBE: What constitutes a **successful reader engagement** in Mirror Mode?
[ ] Achieving a 100% agreement score on all author propositions.
[x] Accurate reconstruction of the author's declared distinction, regardless of whether the reader agrees with the underlying premise --> Mirror Mode cleanly distinguishes `comprehension` from `compliance`.
[ ] Automatically converting author claims into machine-verifiable unit tests.

AUTHOR: The author distinguishes *understanding* from *agreement*. A reader who accurately reconstructs the author's conceptual boundary has achieved a successful mirror, even if they disagree with the author's premise.
DIVERGENCE: Treating Mirror Mode as an evaluation score collapses semantic auditing into a compliance test.
```
````

### Callout Alerts (`[!]` & `[!STRING]`)

Blockquotes starting with `[!]` or `[!<identifier>]` render as unified callout boxes using the document's accent theme:

```markdown
> [!]
> Highlighted callout without a header title

> [!NOTE]
> Information callout with a header title

> [!SYNTHESIS]
> Custom arbitrary callout header
```

- **Bare Highlight `[!]`**: Highlighted callout box without a header.
- **String-Agnostic `[!STRING]`**: Any identifier is accepted (`[!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!INSIGHT]`, etc.) and rendered as the title.
- **Unified Accent Styling**: Color-agnostic design matching the document's `--accent` palette.

---

## Development & Testing

Clone the repository and install dependencies:

```powershell
npm install
```

### Available Scripts

```table
TITLE: NPM Build & Verification Scripts
| Command | Purpose |
| npm test | Run Jest test suite across all parser, compiler, and pipeline tests |
| npm run test:coverage | Run Jest test suite with coverage report |
| npm run typecheck | Execute TypeScript strict typecheck (tsc --noEmit) |
| npm run typecheck:client | Typecheck client JS in templates/app/ via tsconfig.client.json |
| npm run typecheck:all | Typecheck src/, tests/, tools/ (tsconfig.check.json) and client JS (typecheck:client) |
| npm run lint | Execute ESLint across entire codebase |
| npm run build | Compile TypeScript CLI entry point into dist/cli.cjs via esbuild |
| npm run dev | Run compiler directly in development mode via tsx |
| npm run verify | Run typecheck:all, lint, test:coverage, and all geometry/mutation/logo audits |
| .\build.ps1 | Complete sequential pipeline: build, lint, typecheck:all, tests, index.html, and showcase.html |
| .\build.ps1 -lip | "Let It Rip" mode: high-speed build, parallel worker tests, index.html, and showcase.html |
```

### PowerShell Build Runner (`build.ps1`)

Windows workflows can leverage `build.ps1` for complete validation or rapid iterations:

- **Standard Mode** (`.\build.ps1`): Sequentially compiles the project, runs ESLint, runs full TypeScript typechecking (`typecheck:all`), runs all Jest suites, and regenerates `index.html` and `showcase/showcase.html`.
- **Let It Rip Mode** (`.\build.ps1 -lip` or `.\build.ps1 -LetItRip`): High-speed development mode. Skips static linting and typecheck passes, runs test suites with optimized parallel workers (`--maxWorkers=50%`), regenerates `index.html` and `showcase/showcase.html`, and returns immediately without an interactive prompt.

Three TypeScript configs separate concerns: `tsconfig.json` covers `src/` for production builds, `tsconfig.check.json` extends it to include `tests/` and `tools/`, and `tsconfig.client.json` checks browser JS in `templates/app/` under DOM types.

---

## License

MIT License.
