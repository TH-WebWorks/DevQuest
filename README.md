# T&H Quest Log

![Quest Log UI](docs/screenshot-main.png)

World of Warcraft inspired quest tracker for event prep. The app ships as a static site ready for GitHub Pages, with all data stored locally in the browser.

## Quick Start

1. Serve the `public/` directory (`npx serve public` or GitHub Pages).
2. Open `public/index.html` in your browser.
3. Quests auto-save to `localStorage` under `th_quest_log_v1`. Load the demo starter set later via **Settings → Load starter quests** if you want examples.

## Keyboard Shortcuts

- `/` focus the search box.
- `Enter` submits dialogs and forms.
- `Esc` closes dialogs and cancels active drag actions.

## Features

- Add, edit, drag-reorder, and delete quests with XP tracking and progress bar.
- WoW parchment styling with light and dark parchment themes.
- Filters by status, category, and free text search over quest names and tasks.
- Import from CSV or JSON with preview, 100-row guardrail, and override option.
- Export JSON payload with metadata `{ exportedAt, itemCount, version }`.
- Category manager supports quick add, rename, and merge operations.
- Settings panel for theme toggle, compact mode, sort preferences, and seed reset.
- Starts with an empty log so you can build from scratch; load the demo quests any time from Settings.
- Toast feedback, focus outlines, and keyboard accessible controls.
- Inline helper tests in `dev/test.html` to validate CSV parsing and escaping logic.

## Importing from Google Sheets

1. Open your sheet.
2. Choose **File - Download - Comma Separated Values (.csv)**.
3. In the app, click **Import**, review the diff summary, and confirm.
4. Enable the override checkbox if your sheet contains more than 100 rows.

CSV headers are matched case-insensitively. Extra columns are ignored. Rows without a `task` value are skipped.

## Privacy & Storage

- All data persists locally via `localStorage`. No network calls are made unless you later enable a remote provider.
- Clear data from Settings or by removing the `th_quest_log_v1` key in browser DevTools.
- Exports include a metadata block and all quest entries so you can sync manually if needed.

## Development Notes

- No build step. All scripts are ES modules under `public/js/`.
- Run `dev/test.html` in the browser to exercise CSV helpers.
- Keep assets lightweight. Replace `public/assets/parchment.jpg` and `public/assets/crest.svg` with final art before launch.
- Avoid adding dependencies. The app uses vanilla JS, CSS, and HTML.

## Roadmap Targets

- Remote sync stubs are in `public/js/storage.js`. Plug in:
  - Google Apps Script endpoint: implement `load`, `save`, and `merge` with timeouts and UI feedback.
  - Supabase with RLS: require runtime flag before exposing keys.
- PWA support: add `manifest.json` and service worker once caching strategy is defined.
- Leveling curve and printable layouts once XP design is finalized.

Contributions welcome via pull requests. Keep files ascii-clean and avoid em dash characters to match project style.*** End Patch
# DevQuest
A WoW inspired planner/to-do list.
