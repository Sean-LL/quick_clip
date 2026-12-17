# quick_clip

## Purpose
A lightweight web tool for keeping frequently used text snippets in one place and copying any of them with one click. `Readme.md` (Simplified Chinese) is the only requirements doc — read it before changing behaviour.

Snippet kinds the Readme calls for:
- **Static text** — phone numbers, emails, frequently used SQL.
- **Dynamic values** — today's date, current time. Compute these at copy time (a stored "today" goes stale).
- **Markdown templates** — e.g. the work-log template in `Readme.md`.

## Current state
Vanilla HTML/CSS/JS with no dependencies and no build step. Open `index.html` directly, or serve the folder. Also installable as a PWA (Chrome → install icon / 安装页面为应用) when served from `localhost` or HTTPS.

Commands:
- `node --test` — runs the template-resolution tests in `tests/`.
- `python3 -m http.server 8000` — optional static server; then open http://localhost:8000.
- `node tools/make-icons.js` — regenerates the PWA icons in `icons/` (pure-Node rasterizer + PNG encoder, zero dependencies).
- There is no build, lint, or formatter.

Layout:
- `index.html` — page skeleton: top bar, snippet grid, clipboard tray, editor `<dialog>`.
- `styles.css` — all styling, as light and dark themes over one token set. Design tokens are the CSS variables at the top (`:root` light, `:root[data-theme="dark"]` dark); each block takes one of eight tones (`.snippet[data-tone]`, with a dark counterpart per tone) from its position in the list. `--radius` sizes small controls, `--radius-lg` the cards/tray/editor.
- `src/placeholders.js` — resolves `{{token}}` values and `{{#if}}` blocks. Loads as a classic script (merges into `window.QuickClip`) and via `require()` in the tests.
- `src/seed.js` — first-run snippets including the work-log template; same dual loader.
- `src/app.js` — state, view/edit modes, theme toggle, localStorage (`quick-clip.snippets.v1`, `quick-clip.theme.v1`), rendering, clipboard, editor (title / 内容 / 备注), JSON import/export; registers `sw.js` when in a secure context.
- `manifest.json` — PWA manifest: `start_url`/`scope`/`id` are all `"./"` so both a domain root and a GitHub Pages subpath work; white `theme_color`/`background_color` match `--paper`.
- `sw.js` — service worker: precaches the asset list on install, serves cache-first with a background network refresh (stale-while-revalidate), `ignoreSearch` because Chrome launches installed apps with `?source=pwa`-style params.
- `icons/` — `icon-192.png`, `icon-512.png`, `maskable-512.png` (full-bleed dark tile; Android masks the edges). Derived from the favicon design in `index.html` (dark `#1a1d21` rounded tile + `#ffe14d` bar).
- `tools/make-icons.js` — icon generator; geometry constants mirror the favicon SVG.
- `tests/placeholders.test.js` — `node --test` cases for the resolver and the seed template.

Template syntax (implemented in `src/placeholders.js`):
- Values: `{{date}}` → `12-17`, `{{fullDate}}` → `2026-12-17`, `{{year}}` `{{month}}` `{{day}}`, `{{weekday}}` → `周四`, `{{week}}` → ISO week `51`, `{{time}}` → `14:05`.
- If: `{{#if <token> == <value>}}…{{else}}…{{/if}}` (also `!=`). Numeric comparison when both sides are numbers, exact string comparison otherwise. Nesting resolves from the inside out.
- Unknown tokens, unreadable conditions, and unclosed `{{#if}}` blocks are left as written on purpose so typos stay visible in the preview.

## Gotchas
- **Copy is the core action.** Every snippet's primary interaction is "copy to clipboard"; build the UI and data model around that.
- **Templates embed dynamic values.** The work-log heading `##### {{date}} {{weekday}}` is today's month-day plus the weekday, so Markdown templates need placeholders resolved at copy time.
- **Weekday form.** The template uses the short Chinese form (`周四`). Locale formatting with a long weekday (e.g. `zh-CN`) yields `星期四`, so request the short form explicitly.
- **Copy fidelity.** Blank lines inside the template are intentional — don't trim or collapse whitespace when rendering or copying. `src/seed.js` builds the template from an array of lines so exact spacing survives edits; previews go through `textContent`, never `innerHTML`.
- **Two modes.** View mode (default) only copies: a snippet block is one big `<button>`. Adding, editing, deleting, importing, and exporting live behind the top-right 编辑 button; 完成 (or Esc) leaves edit mode.
- **备注 over content, uniform cards.** A snippet's optional `note` is what its card shows when set — verbatim, `{{tokens}}` not expanded; empty/missing note falls back to the resolved content preview. Keep that precedence everywhere card text is produced (`blockParts` and `refreshPreviews`), and don't add badges like the old 动态 tag back onto cards. All cards are the same size: the grid uses `auto-fill minmax(260px, 1fr)` columns plus `grid-auto-rows: 1fr`, with the text clamped — change sizes through those, not per-card heights.
- **Two themes, one token set.** Light is the default look (white page, bright tone per block); dark is opt-in via the 深色/浅色 button, persisted in `quick-clip.theme.v1`, first visit follows `prefers-color-scheme`. An inline bootstrap script in `index.html`'s `<head>` sets `data-theme` before first paint — keep its key in sync with `src/app.js`, and set colors through tokens (`--paper`, `--ink`, `--accent-bg`… ) or `color-mix()` on them so both themes work; hardcoded hex only where a value is identical in both. Dark block tones reuse the light hues as deep tints at one shared lightness; the dark accent is the brand yellow `#ffe14d` with dark text. `src/app.js` mirrors `--paper` into the `theme-color` meta by reading the computed token — don't duplicate the hex there.
- **Copy feedback is instant.** A click flips the block's hint to 已复制 before the async clipboard write settles; a failed write reverts it and shows a notice. Don't add slow animation to this step — the user rejected a one-second sweep as too slow.
- **Classic scripts only.** Chrome blocks `<script type="module">` on `file://`, so `index.html` loads plain scripts in order and they attach to `window.QuickClip`. Keep `src/placeholders.js` and `src/seed.js` loadable in both the browser and Node so the tests can `require` them.
- **PWA needs a served origin.** `file://` can't be installed (no service worker, not a secure context); `src/app.js` guards registration so double-click usage keeps working untouched. Installed app and the same-origin web page share localStorage; `file://` remains a separate store.
- **Keep `sw.js`'s ASSETS list in sync, and bump `CACHE` on every deploy.** Every new file the page loads (script, stylesheet, icon, manifest) must be added to ASSETS or it won't be precached and offline installs will break for it. And whenever any site file changes, bump the CACHE version (`quick-clip-v2` → `v3` → …): the changed sw.js reinstalls and reprecaches the whole bundle into a fresh cache atomically, and the old cache is deleted on activate. Relying on per-asset background refresh alone once shipped a mixed old/new bundle to installed apps (HTML with the theme button, JS without its click handler — button dead until caches happened to realign); background refresh is for freshness between deploys, not for rolling out changes. Precache fetches use `cache: 'reload'` and background refreshes `cache: 'no-cache'` so GitHub Pages' 10-minute HTTP cache can't feed stale copies into the SW cache; `skipWaiting()` + `clients.claim()` make the new bundle take over on the same launch. Don't "fix" any of this by switching to cache-only.
- **Icons are generated, not hand-drawn.** `icons/*.png` come from `node tools/make-icons.js`; if the favicon design in `index.html` changes, update the geometry constants in the generator too and re-run it.
- **ISO week is hand-rolled** in `src/placeholders.js` because `Intl`'s `week` option has uneven browser support.
- **Language.** Readme and template text are Simplified Chinese; keep docs and UI copy consistent unless told otherwise.
