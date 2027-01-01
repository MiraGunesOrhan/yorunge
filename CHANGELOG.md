# Changelog

All notable changes to **Yörünge** are documented in this file.

## [1.0.0] - 2027-01-01

### Added
- **Clean empty start & onboarding guide:** Zero personal data and zero pre-filled sample records on first load, with a dismissible and reopenable step-by-step getting started guide.
- **Dynamic courses & learning areas:** Create, edit, sort (priority/name), archive/restore (preserving historical reports), and delete learning areas with color tags, weekly targets, optional credits, exam dates, and exercise targets.
- **Topic management:** Add, edit, complete/reopen, delete, and reorder (`↑`/`↓`) topics per learning area with progress percentage, target duration, target date, and notes.
- **Live study session timer:** Start, pause (break excluded from net duration), resume, finish & save (with duplicate-save prevention via `sessionId`), and cancel — persisted across page reloads in `localStorage`.
- **Stopwatch with split laps:** High-precision (`00:00:00.0`) stopwatch with Start/Pause/Resume, split lap recording table, reset, reload persistence, and one-click transfer into a study log entry.
- **Weekly schedule & blocks:** Arbitrary week/year navigation, overlap-validated study blocks with `Planned` / `Completed` / `Not completed` status, separate planned vs. actual net duration tracking, manual study logs, and daily quick tasks.
- **Progress & reports:** Daily, weekly, monthly, and all-time summaries, last-4-weeks breakdown chart, course time distribution (preserving archived courses), and honest zero reporting when empty.
- **Reading tracker & daily habits:** Book list CRUD, reading session logs, page/duration progress bars, and weekly habit grid with streaks and future-date lock.
- **Goals, upcoming exams & grade tracker:** Automatic countdown with past dates separated into a collapsible section, plus customizable per-course grading components with explicit weight-sum (`!= 100%`) warnings before calculation.
- **Turkish / English localization (`TR / EN`):** Instant language switching from top bar or Settings with full dictionary parity enforced by automated tests.
- **Privacy, data management & optional on-device AI:** Schema-validated (`schemaVersion: 2`) JSON export/import, confirmed delete-all, Undo support, light/dark themes, PWA manifest, and optional browser on-device `LanguageModel` support with zero external API keys or external chat links.
- **CI & GitHub Pages deployment:** Automated Node.js test suite (`tests/model.test.mjs`, `tests/i18n.test.mjs`, `tests/dom-ids.test.mjs`) and static GitHub Pages workflow.
