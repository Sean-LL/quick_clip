# quick_clip

## Purpose
A lightweight web tool for keeping frequently used text snippets in one place and copying any of them with one click. `Readme.md` (Simplified Chinese) is the only requirements doc — read it before changing behaviour.

Snippet kinds the Readme calls for:
- **Static text** — phone numbers, emails, frequently used SQL.
- **Dynamic values** — today's date, current time. Compute these at copy time (a stored "today" goes stale).
- **Markdown templates** — e.g. the work-log template in `Readme.md`.

## Current state
Pre-implementation: `Readme.md` is the only file. There is no stack, build system, tests, or git history yet, so there are currently no build / lint / test commands to run. Once code lands, replace this section with the real commands and the directory layout.

## Gotchas
- **Copy is the core action.** Every snippet's primary interaction is "copy to clipboard"; build the UI and data model around that.
- **Templates embed dynamic values.** The work-log heading `##### 12-17 周四` is today's month-day plus the weekday, so Markdown templates need placeholders resolved at copy time.
- **Weekday form.** The template uses the short Chinese form (`周四`). Locale formatting with a long weekday (e.g. `zh-CN`) yields `星期四`, so request the short form explicitly.
- **Copy fidelity.** Blank lines between sections and the trailing space on the empty `- ` bullets are intentional — don't trim or collapse whitespace when rendering or copying. (`Readme.md`'s last bullet is a bare `-` and the file has no final newline; that is an inconsistency in the source, not a spec — keep `- `.)
- **Language.** Readme and template text are Simplified Chinese; keep docs and UI copy consistent unless told otherwise.
